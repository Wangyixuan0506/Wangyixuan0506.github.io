(() => {
  const section = document.querySelector('.research-scroll');
  if (!section || !CSS.supports('height', '100svh')) return;
  const scene = section.querySelector('.research-scene');
  const motion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 37.5rem)');
  const mobile = matchMedia('(max-width: 40rem)');
  let frame = 0;

  function between(progress, start, end) {
    const position = Math.min(1, Math.max(0, (progress - start) / (end - start)));
    return position * position * (3 - 2 * position);
  }

  function render() {
    frame = 0;
    if (!motion.matches) return;

    const bounds = section.getBoundingClientRect();
    const travel = bounds.height - scene.getBoundingClientRect().height;
    if (travel <= 0) return;
    const progress = Math.min(1, Math.max(0, -bounds.top / travel));
    const focus = between(progress, .08, .43) * (1 - between(progress, .64, .91));
    const caption = between(progress, .25, .49);
    const end = between(progress, .72, .94);
    const small = mobile.matches;

    section.style.setProperty('--plot-scale', 1 + (small ? .065 : .135) * focus);
    section.style.setProperty('--plot-y', (-focus * (small ? 4 : 10)) + 'px');
    section.style.setProperty('--title-alpha', 1 - .32 * focus);
    section.style.setProperty('--title-y', (-focus * (small ? 4 : 8)) + 'px');
    section.style.setProperty('--caption-alpha', caption);
    section.style.setProperty('--caption-y', ((1 - caption) * 8) + 'px');
    section.style.setProperty('--focus-alpha', focus);
    section.style.setProperty('--cta-alpha', end);
    section.toggleAttribute('data-cta', end > .7);
  }

  function requestRender() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function applyPreference() {
    section.toggleAttribute('data-active', motion.matches);
    requestRender();
  }

  addEventListener('scroll', requestRender, { passive: true });
  addEventListener('resize', requestRender, { passive: true });
  motion.addEventListener('change', applyPreference);
  mobile.addEventListener('change', requestRender);
  applyPreference();
})();
