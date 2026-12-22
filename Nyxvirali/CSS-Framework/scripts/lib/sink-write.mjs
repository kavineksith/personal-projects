// fd-anchored, symlink-proof sink writer for scripts/jit-scan.mjs.
//
// hostile in-tree writer swaps an INTERMEDIATE directory of the sink path
// for a symlink to an outside location between the pre-write checks and
// the open(). POSIX O_NOFOLLOW only guards the FINAL path component, and
// any path-based check-then-write sequence is raceable — the 1.0.6 guard
// (lstat component walk + O_NOFOLLOW) was demonstrably beaten by flipping
// `scss/` mid-scan: the write landed outside the root while the scan exited
// 0 with "Wrote …". The 1.0.7 fd-anchored write closed that class, but the
// fixed here, see steps 3 and 4 below): the post-write verification was
// still PATH-based, and the final open still truncated before containment
// was proven.
//
// Closure strategy — the strongest portable form, layered:
//   1. ANCHOR: the allowed boundary root directory is opened ONCE, and every
//      component below it is addressed through /proc/self/fd/<fd>/<name>:
//      the kernel resolves <name> relative to the OPEN descriptor, so no
//      directory above it can be swapped out from under the write.
//   2. GUARDED WALK: every component is opened with O_NOFOLLOW (each one is
//      the FINAL component of its /proc path) — a symlink at ANY level,
//      planted at ANY moment, makes that open itself fail. A missing
//      component is created with mkdir THROUGH the anchor (which cannot
//      land outside the verified directory) and then re-opened guarded.
//      1.0.7 verification resolved the sink's PATH after the write — a
//      racer with two real directories (the anchored payload dir and a
//      decoy holding an innocent same-named file) could swap the decoy onto
//      the path between the write and the check, the check inspected the
//      decoy and passed, and writeSink resolved with the payload sitting
//      outside the root (53/20,000 rounds on Node 24, 18/12,000 on Node
//      22.22.3, plus an end-to-end CLI capture: exit 0 + "Wrote …"). The
//      check is now taken BEFORE the write handle closes: readlink of
//      /proc/self/fd/<fd> — the kernel-resolved CURRENT location of the
//      written inode — must be inside the allowed roots, and every anchored
//      component fd still held is re-readlinked the same way. A decoy on
//      the path cannot move the write handle's inode, so the swap cannot
//      fool it. The path-based verification is kept as belt-and-braces.
//      deliberately omits O_TRUNC. The 1.0.7 open(O_TRUNC|O_CREAT) truncated
//      or created the target BEFORE the fd containment check ran: if the
//      anchored parent had been renamed outside between the component open
//      and the final open, the open itself destroyed a pre-existing victim
//      file (truncated to 0) and the throw path skipped the cleanup logic
//      entirely. Containment is now proven with the write handle FIRST;
//      only then are the previous bytes replaced. The pre-existing sink's
//      bytes are snapshotted through the same handle before the
//      replacement, so every failure path restores them byte-identically,
//      and a sink the failed write itself created is unlinked (verified:
//      only when provably empty or exactly this write's payload).
//
// Platforms without /proc/self/fd (or with it restricted) fall back to the
// legacy verified path: final-component O_NOFOLLOW open where the platform
// provides it, an immediate pre-open symlink re-scan of the components, and
// the same post-write verification. Either way, a write that landed — or
// would land — outside the root is an ERROR (exit != 0), never a green run.
//
// Documented residual (unchanged, POSIX-inherent): hardlink twins of the
// sink outside the root share the inode and are updated with it — no
import { lstat, mkdir, open, readlink, realpath, readFile, rm, writeFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";

const PROC_FD = "/proc/self/fd";
const HAS_O_NOFOLLOW = typeof fsConstants.O_NOFOLLOW === "number";
const DIR_OPEN_FLAGS =
  fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | (HAS_O_NOFOLLOW ? fsConstants.O_NOFOLLOW : 0);
// O_CREAT — a separate no-O_CREAT probe decides whether the sink
// pre-exists (its bytes must survive every failure path) and only the
// deliberate create-open adds O_CREAT. O_RDWR (not O_WRONLY) is required
// so the SAME descriptor can read back the bytes it replaces: restoring a
// pre-existing victim through the write handle is the only same-inode
// guarantee that survives a decoy swap on the path (a second, read-only
// open could resolve to a DIFFERENT inode between the two opens).
const FINAL_OPEN_FLAGS = fsConstants.O_RDWR | (HAS_O_NOFOLLOW ? fsConstants.O_NOFOLLOW : 0);
// The non-/proc fallback keeps the 1.0.6 semantics (its residual path race
// post-write verification with its verified data-matched cleanup.
const FILE_OPEN_FLAGS =
  fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_TRUNC | (HAS_O_NOFOLLOW ? fsConstants.O_NOFOLLOW : 0);

class AnchoringUnavailableError extends Error {
  constructor(reason) {
    super(`fd-anchored writing unavailable (${reason}); falling back to the verified path write.`);
    this.code = "EANCHORING";
    this.cause = reason;
  }
}

// The kernel refuses an O_NOFOLLOW open of a symlinked component with ELOOP
// (file opens) or, when O_DIRECTORY is also set, with ENOTDIR on some
// kernels — either way the open FAILED CLOSED; the lstat here only picks a
// precise error message, it is not part of the guard.
async function componentRefusalError(compPath, openErr, description, dest) {
  let isLink = false;
  try { isLink = (await lstat(compPath)).isSymbolicLink(); } catch { /* raced away; the open already refused */ }
  if (isLink) {
    return new Error(
      `${description} must not be a symlink (component: ${compPath}); a link can redirect the write outside the project root: ${dest}.`
    );
  }
  return new Error(
    `${description} must be a real directory (component: ${compPath}, anchored open failed with ${openErr.code}): ${dest}.`
  );
}

// unit tests. `data`, when provided, enables a verified best-effort cleanup:
// if the escaped file's bytes are exactly what this scan wrote, they are
// removed; anything else is left in place for an operator to inspect.
export async function verifySinkInsideRoots(dest, boundary, isInsideRoots, data = null, description = "Output file") {
  let real;
  try {
    real = await realpath(dest);
  } catch {
    throw new Error(
      `${description} disappeared during the write (the output path was mutated mid-scan): ${dest}.`
    );
  }
  if (!isInsideRoots(real)) {
    if (typeof data === "string") {
      try {
        const written = await readFile(real, "utf8");
        if (written === data) await rm(real, { force: true });
      } catch { /* best-effort verified cleanup only */ }
    }
    throw new Error(
      `${description} escaped the project root during the write (the output path was mutated mid-scan): ${dest} (real ${real}).`
    );
  }
  let component = dest;
  while (component !== boundary && component !== path.dirname(component)) {
    let info;
    try { info = await lstat(component); } catch {
      throw new Error(
        `${description} was mutated during the write (component disappeared: ${component}): ${dest}.`
      );
    }
    if (info.isSymbolicLink()) {
      throw new Error(
        `${description} must not be a symlink (component: ${component}) — the output path was mutated during the write: ${dest}.`
      );
    }
    component = path.dirname(component);
  }
}

// The kernel-resolved path of an OPEN descriptor (readlink /proc/self/fd/<fd>)
// is the descriptor's CURRENT location — if the directory the write was
// anchored to was renamed outside the roots after it was opened, this is
// what shows it. Unavailable readlink is not an error: the anchored walk
// itself pins every component above the final one.
async function assertDescriptorInside(procFdPath, isInsideRoots, description, dest) {
  let resolved;
  try {
    resolved = await readlink(procFdPath);
  } catch {
    return;
  }
  if (!isInsideRoots(resolved)) {
    throw new Error(
      `${description} escaped the project root during the write (the sink directory was moved; resolved ${resolved}): ${dest}.`
    );
  }
}

// with the descriptor STILL OPEN after the payload write. readlink of
// /proc/self/fd/<fd> yields the kernel-resolved CURRENT location of the
// descriptor's inode: a decoy directory swapped onto the old PATH cannot
// move the inode the fd points at, so this check cannot be fooled by the
// decoy-swap that defeated the path-based verification (53/20,000 rounds
// the advisory pre-write check above, a readlink failure here is an ERROR:
// this write already required /proc/self/fd to be usable (the anchored walk
// itself probed it), so containment that cannot be verified is containment
// that failed — the write errors loudly instead of resolving green.
async function assertWriteDescriptorInside(procFdPath, isInsideRoots, description, dest) {
  let resolved;
  try {
    resolved = await readlink(procFdPath);
  } catch (err) {
    throw new Error(
      `${description} containment could not be verified after the write (write handle location unavailable: ${err.code}); failing closed: ${dest}.`
    );
  }
  if (!isInsideRoots(resolved)) {
    throw new Error(
      `${description} escaped the project root during the write (the sink was moved outside while the write handle was open; fd resolved ${resolved}): ${dest}.`
    );
  }
}

// Positional (pread-style) read of a whole handle — does NOT touch the
// descriptor's file position (unlike FileHandle#readFile, which leaves it
// at EOF). This matters because FileHandle#writeFile writes at the
// descriptor's CURRENT position: the snapshot MUST therefore be a
// positional read, or the subsequent payload write would land at the old
// EOF behind a run of NUL bytes instead of replacing the content from
// offset 0.
async function readHandleAt(fh) {
  const { size } = await fh.stat();
  const buf = Buffer.alloc(size);
  let pos = 0;
  while (pos < size) {
    const { bytesRead } = await fh.read(buf, pos, size - pos, pos);
    if (bytesRead === 0) break; // truncated concurrently: return what was read
    pos += bytesRead;
  }
  return pos === size ? buf : buf.subarray(0, pos);
}

// Positional (pwrite-style) whole-buffer write at offset 0 — used for the
// failure-path RESTORE only. The payload write itself deliberately stays
// on FileHandle#writeFile: it is the standard write surface (the snapshot
// above is positional, so the descriptor position is still 0 and the write
// replaces the content from offset 0 — exact O_TRUNC semantics), and it is
// adjudicate the kernel-resolved write location.
async function writeHandleAt(fh, buffer) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesWritten } = await fh.write(buffer, offset, buffer.length - offset, offset);
    offset += bytesWritten;
  }
}

// discipline as the success path (the success path's verification removes
// an escaped sink only when its bytes are provably this scan's own). Two
// cases, both best-effort with a loud warning — a racer can beat any
// cleanup, but the loud error has already fired, and that is the
// guarantee this module makes:
//   - a sink OUR open created: unlinked only when it is provably empty or
//     holds exactly this write's payload, and only through the STILL-OPEN
//     anchored parent descriptor (/proc/self/fd/<fd>/<name>) after
//     proving that path still names the written inode — deleting through
//     the pinned directory fd is immune to the racer's directory renames,
//     which can hide the file from any absolute-path unlink (residual: a
//     racer that swaps the name INSIDE the pinned directory between the
//     inode check and the rm can still cost us the unlink — its own file,
//     never a bystander's);
//   - a PRE-EXISTING sink (a potential victim): the bytes snapshotted
//     through the write handle before the replacement are written back
//     through that same handle, so the victim is byte-identical after the
//     failure even when the write physically landed in it.
async function cleanupFailedSinkWrite(fh, cause, { created, snapshot, data, description, dest, dir, sinkName }) {
  const warn = (what, err) => console.error(
    `${description} failure cleanup could not ${what} (${dest}): ${err && err.message ? err.message : err} — original failure: ${cause && cause.message}.`
  );
  try {
    if (created) {
      // Unlink THROUGH the anchored parent descriptor: the racer moves
      // whole directories, and an absolute-path unlink loses sight of the
      // file the moment its directory is renamed — the /proc path resolves
      // <name> relative to the OPEN descriptor, so it still names our file
      // wherever the directory now lives.
      const anchored = `${PROC_FD}/${dir.fd}/${sinkName}`;
      let current = null;
      try { current = await readHandleAt(fh); } catch { /* unreadable: do not unlink */ }
      const provablyOurs =
        (current !== null && current.length === 0) ||
        (current !== null && typeof data === "string" && current.equals(Buffer.from(data, "utf8")));
      if (!provablyOurs) return; // foreign bytes: leave them for an operator
      let fdStat, pathStat;
      try { fdStat = await fh.stat(); pathStat = await lstat(anchored); } catch (err) { warn(`prove the created sink (anchored at ${anchored}) is the written inode`, err); return; }
      if (fdStat.dev !== pathStat.dev || fdStat.ino !== pathStat.ino) {
        warn(`unlink the created sink (anchored at ${anchored})`, new Error("path no longer names the written inode"));
        return;
      }
      try { await rm(anchored, { force: true }); } catch (err) { warn(`unlink the created sink (anchored at ${anchored})`, err); }
      return;
    }
    if (snapshot !== null) {
      // Restore the victim THROUGH the write handle: the path may be decoyed
      // (the racer parked a decoy on it), but the handle still names the
      // inode that was truncated, and that is where the bytes must go back.
      try {
        await fh.truncate(0);
        if (snapshot.length > 0) await writeHandleAt(fh, snapshot);
      } catch (err) {
        warn("restore the pre-existing sink's original bytes", err);
      }
    }
  } catch (err) {
    warn("finish", err);
  }
}

async function writeSinkAnchored(dest, data, { boundary, isInsideRoots, description }) {
  // Components of the sink's PARENT below the boundary, shallowest first.
  const parent = path.dirname(dest);
  const chain = [];
  let cursor = parent;
  while (cursor !== boundary && cursor !== path.dirname(cursor)) {
    chain.unshift(cursor);
    cursor = path.dirname(cursor);
  }
  if (cursor !== boundary) {
    throw new Error(`${description} must stay inside the project root: ${dest} (boundary ${boundary}).`);
  }
  // 1. Anchor: the boundary root (a trust anchor by definition — package
  // root or invoking cwd; it may legitimately be reached through symlinks,
  // which is why this open deliberately does NOT use O_NOFOLLOW).
  const anchor = await open(boundary, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY);
  try {
    // /proc/self/fd/<fd> must resolve back into this directory for the
    // anchored walk to be possible at all (Linux).
    try {
      const probe = await open(`${PROC_FD}/${anchor.fd}`, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY);
      await probe.close();
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "ENOTDIR" || err.code === "EACCES" || err.code === "EPERM")) {
        throw new AnchoringUnavailableError(err.code);
      }
      throw err;
    }
    let dir = anchor;
    const opened = [];
    try {
      for (const compPath of chain) {
        const name = path.basename(compPath);
        let next = null;
        for (let attempt = 0; next === null; attempt++) {
          let err;
          try {
            next = await open(`${PROC_FD}/${dir.fd}/${name}`, DIR_OPEN_FLAGS);
            break;
          } catch (openErr) {
            err = openErr;
          }
          if (err.code === "ELOOP" || err.code === "ENOTDIR") {
            // A symlink sits at this component RIGHT NOW: refuse (the open
            // already failed closed; the lstat only picks the message).
            throw await componentRefusalError(compPath, err, description, dest);
          }
          if (err.code !== "ENOENT") throw err;
          if (attempt >= 4) throw err; // persistently vanishing component: fail loudly
          // Missing (or racer-deleted) component: create it THROUGH the
          // anchor (an anchored mkdir cannot land outside the verified
          // directory), then re-open guarded — a link swapped onto the new
          // name between the mkdir and this open is refused by the open
          // itself. Bounded retries absorb an attacker deleting freshly
          // created directories (a denial-of-service outcome either way —
          // never an escape).
          try {
            await mkdir(`${PROC_FD}/${dir.fd}/${name}`);
          } catch (mkErr) {
            if (mkErr.code !== "EEXIST") throw mkErr; // raced creator: fine, the guarded open decides
          }
        }
        opened.push(next);
        dir = next;
      }
      // 2. The sink itself: the FINAL component, opened through the fully
      // anchored parent — O_NOFOLLOW refuses a symlink here (ELOOP), and a
      // deliberately withholds BOTH O_TRUNC and O_CREAT — the 1.0.7
      // open(O_TRUNC|O_CREAT) destroyed the target BEFORE the containment
      // proof ran (a pre-existing victim outside the root was truncated to
      // 0 and the throw path left it uncleaned). A no-O_CREAT probe first
      // tells a PRE-EXISTING sink (a potential victim whose bytes must
      // survive) from one this write creates; the create-open runs only on
      // ENOENT.
      const sinkName = path.basename(dest);
      let fh;
      let created = false;
      try {
        try {
          fh = await open(`${PROC_FD}/${dir.fd}/${sinkName}`, FINAL_OPEN_FLAGS, 0o666);
        } catch (err) {
          if (err.code !== "ENOENT") throw err;
          fh = await open(`${PROC_FD}/${dir.fd}/${sinkName}`, FINAL_OPEN_FLAGS | fsConstants.O_CREAT, 0o666);
          created = true;
        }
      } catch (err) {
        if (err.code === "ELOOP") {
          throw new Error(`${description} must not be a symlink (open refused to follow it): ${dest}.`);
        }
        if (err.code === "EISDIR") {
          throw new Error(`${description} must be a file, but the sink path is a directory: ${dest}.`);
        }
        throw err;
      }
      let snapshot = null;
      try {
        // Containment proof at the moment of the write: where the kernel
        // ACTUALLY put the sink must be inside the roots.
        await assertDescriptorInside(`${PROC_FD}/${fh.fd}`, isInsideRoots, description, dest);
        // THE WRITE HANDLE, so any failure after this point can restore
        // them byte-identically — the restore goes back through the same
        // descriptor, immune to a decoy swapped onto the path.
        if (!created) {
          try { snapshot = await readHandleAt(fh); } catch { /* best-effort; failure below still never truncates */ }
        }
        // Only NOW is the previous content replaced. The snapshot above is
        // a positional read, so the descriptor position is still 0 and
        // writeFile replaces the content from offset 0 — exact O_TRUNC
        // semantics, just AFTER the containment proof instead of before it.
        await fh.truncate(0);
        await fh.writeFile(data, "utf8");
        // check, with the write handle still open — readlink of
        // /proc/self/fd/<fh.fd> is the kernel-resolved CURRENT location of
        // the inode the payload was written to. A racer swapping a decoy
        // onto the sink PATH cannot move this inode, so a decoy swap cannot
        // produce a green result. Every anchored component fd still held
        // is re-readlinked the same way.
        await assertWriteDescriptorInside(`${PROC_FD}/${fh.fd}`, isInsideRoots, description, dest);
        for (const handle of [anchor, ...opened]) {
          await assertWriteDescriptorInside(`${PROC_FD}/${handle.fd}`, isInsideRoots, description, dest);
        }
      } catch (err) {
        // The throw path performs the SAME cleanup discipline as the
        // unlinked (verified, through the anchored parent descriptor), a
        // pre-existing victim is restored.
        await cleanupFailedSinkWrite(fh, err, { created, snapshot, data, description, dest, dir, sinkName });
        throw err;
      } finally {
        await fh.close();
      }
    } finally {
      for (const handle of opened) await handle.close().catch(() => {});
    }
  } finally {
    await anchor.close();
  }
}

// Legacy verified path for platforms without usable /proc/self/fd. The
// intermediate-component race window is inherent to path-based writes; it is
// narrowed by an immediate pre-open component re-scan (no mkdir between the
// scan and the open when the directory exists) and CLOSED as a false-green
// by the post-write verification: an escape fails the gate loudly.
async function writeSinkFallback(dest, data, { boundary, isInsideRoots, description }) {
  await mkdir(path.dirname(dest), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    // Re-scan every existing component immediately before the open: no
    // symlink may sit anywhere in the sink path (a fresh one planted after
    // the caller's static guard is still caught here).
    let component = dest;
    while (component !== boundary && component !== path.dirname(component)) {
      let info;
      try { info = await lstat(component); } catch { break; } // not created yet (first run)
      if (info.isSymbolicLink()) {
        throw new Error(
          `${description} must not be a symlink (component: ${component}); a link can redirect the write outside the project root: ${dest}.`
        );
      }
      component = path.dirname(component);
    }
    if (HAS_O_NOFOLLOW) {
      let fh;
      try {
        fh = await open(dest, FILE_OPEN_FLAGS, 0o666);
      } catch (err) {
        if (err.code === "ELOOP") {
          throw new Error(`${description} must not be a symlink (open refused to follow it): ${dest}.`);
        }
        if (err.code === "EISDIR") {
          throw new Error(`${description} must be a file, but the sink path is a directory: ${dest}.`);
        }
        if (err.code === "ENOENT" && attempt === 0) {
          // The output directory vanished between the mkdir and the open
          // (raced deletion): re-create it once, re-scan, retry.
          await mkdir(path.dirname(dest), { recursive: true });
          continue;
        }
        throw err;
      }
      try {
        await fh.writeFile(data, "utf8");
      } finally {
        await fh.close();
      }
      return;
    }
    await writeFile(dest, data);
    return;
  }
}

// Public entry point. `boundary` is the allowed root the caller already
// validated lexically (jit-scan's allowedRoots match); `isInsideRoots` is
// the canonical-roots containment predicate the caller computed from the
// realpath-resolved allowed roots.
export async function writeSink(dest, data, { boundary, isInsideRoots, description = "Output file" }) {
  if (typeof dest !== "string" || typeof boundary !== "string" || typeof isInsideRoots !== "function") {
    throw new TypeError("writeSink(dest, data, { boundary, isInsideRoots, description }) is required.");
  }
  if (dest === boundary) {
    // The sink is the boundary root itself (e.g. --out .): fail closed.
    throw new Error(`${description} must be a file inside the project root, not the root directory itself: ${dest}.`);
  }
  let anchored = true;
  try {
    await writeSinkAnchored(dest, data, { boundary, isInsideRoots, description });
  } catch (err) {
    if (err && err.code === "EANCHORING") {
      anchored = false;
      await writeSinkFallback(dest, data, { boundary, isInsideRoots, description });
    } else {
      throw err;
    }
  }
  // 3. Post-write verification runs on EVERY path — the write must have
  // LANDED inside the roots, whatever happened to the tree during it.
  // Belt-and-braces behind the authoritative fd-anchored check (see
  // non-/proc fallback above.
  await verifySinkInsideRoots(dest, boundary, isInsideRoots, data, description);
  return anchored;
}
