// Content stays readable if JavaScript or motion is disabled.
const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
if (motion.matches && 'IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      reveal.unobserve(entry.target)
      entry.target.classList.add('revealed')
    }
  }, { rootMargin: '0px 0px 12px' })
  document.querySelectorAll('[data-reveal]').forEach(element => reveal.observe(element))
}
