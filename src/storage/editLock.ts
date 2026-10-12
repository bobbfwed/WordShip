export async function withMissionEditLock(action: () => Promise<void>): Promise<void> {
  if (!navigator.locks) throw new Error('This browser cannot coordinate changes safely. Use a current browser on localhost or HTTPS.');
  await navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
    if (!lock) throw new Error('A mission is running in another tab. Finish it before resetting or adjusting this profile.');
    await action();
  });
}
