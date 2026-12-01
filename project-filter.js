const controls = document.querySelector('.project-controls');
const buttons = [...controls.querySelectorAll('button[data-filter]')];
const count = controls.querySelector('.project-count');
const projects = [...document.querySelectorAll('[data-project]')];
const cards = document.querySelector('.cards');
const projectType = controls.querySelector('#project-type');

for (const button of buttons) {
  projectType?.add(new Option(button.textContent, button.dataset.filter));
}

function filterProjects(activeButton) {
  const filter = activeButton.dataset.filter;
  if (projectType) projectType.value = filter;
  let visibleCount = 0;

  for (const project of projects) {
    const matches = filter === 'all' || project.dataset.project === filter;
    project.hidden = !matches;
    if (matches) visibleCount += 1;
  }

  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button === activeButton));
  }

  cards.hidden = !cards.querySelector('[data-project]:not([hidden])');
  count.textContent = visibleCount === 1 ? '1 project shown' : `${visibleCount} projects shown`;
}

for (const button of buttons) {
  button.addEventListener('click', () => filterProjects(button));
}
projectType?.addEventListener('change', () => {
  const button = buttons.find(option => option.dataset.filter === projectType.value);
  if (button) filterProjects(button);
});
filterProjects(buttons[0]);
controls.hidden = false;


const menu = document.querySelector('.site-menu-toggle');
const nav = document.querySelector('#site-nav');

if (menu && nav) {
  const phone = window.matchMedia('(max-width: 45rem)');
  const setMenu = open => menu.setAttribute('aria-expanded', String(open));

  menu.hidden = false;
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
  nav.addEventListener('click', event => {
    if (phone.matches && event.target.closest('a')) setMenu(false);
  });
  menu.parentElement.addEventListener('keydown', event => {
    if (event.key === 'Escape' && phone.matches && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus();
    }
  });
  phone.addEventListener('change', () => {
    if (phone.matches && nav.contains(document.activeElement)) menu.focus();
    setMenu(false);
  });
}
