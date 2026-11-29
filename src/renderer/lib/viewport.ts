/**
 * Viewport plumbing for phones.
 *  - `ios-standalone` class: iOS home-screen PWAs get a blurred system edge at
 *    the top; we reserve a little extra space so the header sits below it.
 *  - `--vv-h` / `--vv-top` follow the visual viewport ONLY while the keyboard
 *    is open, otherwise the app uses 100% and never leaves dead space.
 */
export function initViewport(): void {
  const root = document.documentElement;
  const nav = navigator as Navigator & { standalone?: boolean };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  if (isIOS && standalone) root.classList.add("ios-standalone");

  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    const keyboardOpen = window.innerHeight - vv.height > 120;
    if (keyboardOpen) {
      root.style.setProperty("--vv-h", `${vv.height}px`);
      root.style.setProperty("--vv-top", `${vv.offsetTop}px`);
    } else {
      root.style.setProperty("--vv-h", "100%");
      root.style.setProperty("--vv-top", "0px");
    }
  };
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  window.addEventListener("orientationchange", () => setTimeout(update, 250));
  update();
}
