export function positionContextMenu(menu, x, y) {
  menu.classList.add('open');
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
}

export function appendContextChoice(menu, item, onSelect) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = item.title;
  if (item.description) button.title = item.description;
  button.addEventListener('click', () => onSelect(item));
  menu.append(button);
  return button;
}

export function appendSubmenu(menu, title, items, onSelect) {
  const trigger = document.createElement('button');
  const panel = document.createElement('div');
  trigger.type = 'button';
  trigger.className = 'context-submenu-trigger';
  trigger.textContent = title;
  trigger.setAttribute('aria-expanded', 'false');
  panel.className = 'context-menu context-submenu';
  panel.id = `context-submenu-${crypto.randomUUID()}`;
  trigger.setAttribute('aria-controls', panel.id);
  const show = (focus = false) => {
    if (trigger.disabled) return;
    trigger.setAttribute('aria-expanded', 'true');
    panel.classList.add('open');
    const { left, right, top } = trigger.getBoundingClientRect();
    const width = panel.getBoundingClientRect().width;
    positionContextMenu(panel, right + width + 8 <= window.innerWidth ? right : left - width, top);
    if (focus) panel.firstElementChild?.focus();
  };
  trigger.addEventListener('pointerenter', () => show());
  trigger.addEventListener('click', event => { event.stopPropagation(); show(true); });
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowRight') return;
    event.preventDefault();
    show(true);
  });
  panel.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    panel.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  });
  menu.append(trigger, panel);
  const fill = choices => {
    if (!choices.length) { trigger.remove(); panel.remove(); return; }
    for (const item of choices) appendContextChoice(panel, item, onSelect);
    trigger.disabled = false;
    if (trigger.matches(':hover')) show();
  };
  if (Array.isArray(items)) fill(items);
  else {
    trigger.disabled = true;
    Promise.resolve(items).then(fill, () => fill([]));
  }
  return trigger;
}
