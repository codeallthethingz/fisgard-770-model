/** Resolves once the browser has drawn what is on the page now. A hidden tab draws nothing, so it waits only a moment there. */
export function painted(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    setTimeout(resolve, 250);
  });
}

/** Shows the spinning mannequin instead of the page while something slow is built. */
export async function whileLoading(build: () => void | Promise<void>) {
  document.body.classList.add('loading');
  await painted();
  await build();
  await painted();
  document.body.classList.remove('loading');
}
