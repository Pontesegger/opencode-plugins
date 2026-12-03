// A family includes parents and siblings too. Only this session and its
// non-archived descendants own work represented by this prompt's scanner.
export function isBusy(sessionID, data, location) {
  if (!sessionID) return false;
  if (data.session.status(sessionID) === "running") return true;
  const owned = new Set([sessionID]);
  for (const id of data.session.family(sessionID)) {
    const seen = new Set();
    let current = id;
    while (current && current !== sessionID && !seen.has(current)) {
      seen.add(current);
      const session = data.session.get(current);
      if (session?.time?.archived) break;
      current = session?.parentID;
    }
    if (current === sessionID) owned.add(id);
  }
  return [...owned].some((id) => {
    if (data.session.status(id) === "running") return true;
    const ownerLocation = data.session.get(id)?.location ?? location ?? data.location.default();
    return data.shell.list(ownerLocation).some((shell) =>
      shell.status === "running" && shell.metadata?.sessionID === id,
    );
  });
}
