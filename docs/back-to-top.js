(() => {
  const button = document.querySelector('.back-to-top');
  function updateVisibility() {
    button.hidden = window.scrollY < window.innerHeight;
  }

  button.addEventListener('click', () => {
    document.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  window.addEventListener('scroll', updateVisibility, { passive: true });
  window.addEventListener('resize', updateVisibility);
  updateVisibility();
})();
