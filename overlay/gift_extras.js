  const giftExtrasPanels = new WeakMap();

  function refreshGiftExtras(cart) {
    giftExtrasPanels.get(cart)?.refresh();
  }

  function renderGiftExtras(cart) {
    const previous = giftExtrasPanels.get(cart);
    if (previous) return previous.panel;

    const panel = element('details', undefined, 'gift-extras');
    const summary = element('summary', 'Оформление подарка');
    summary.append(element('span', 'Коробка, пакет или открытка'));
    const controls = element('div', undefined, 'gift-extras-categories');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Вид оформления');
    const status = element('p', undefined, 'gift-extras-status muted');
    status.setAttribute('role', 'status');
    const options = element('ul', undefined, 'gift-extras-options');
    options.setAttribute('aria-label', 'Товары для оформления подарка');
    const sizing = element('p', 'Размер коробки можно проверить в карточке товара.', 'gift-extras-sizing muted');
    sizing.hidden = true;
    const recovery = element('div', undefined, 'actions gift-extras-recovery');
    const catalog = new Map();
    const requested = Object.hasOwn(giftExtras, cart.giftExtraRequested) ? cart.giftExtraRequested : '';
    let category = requested || 'giftBox';

    const tabs = Object.entries(giftExtras).map(([role, title]) => {
      const tab = button(title, () => {
        category = role;
        load();
      }, 'gift-extras-category');
      controls.append(tab);
      return [role, tab];
    });

    function choose(item, items) {
      if (state.cart !== cart || cart.detailBusy || cart.transfer) return;
      const current = cart.lines.find(line => line.active && line.item.category === item.category);
      if (activeItems().some(active => productIdentity(active) === productIdentity(item))) return;
      const selected = activeItems().filter(active => active.category !== item.category);
      if (!fitsBudget([...selected, item], cart.criteria)) {
        refresh();
        return;
      }
      const line = {key: current?.key || item.id, item, active: true, replaced: Boolean(current)};
      const before = cart.lines.filter(entry => entry.item.category !== item.category);
      if (!tryUpdate([...before, line])) return;
      cart.catalog = [...new Map([...cart.catalog, ...items].map(candidate => [candidate.id, candidate])).values()];
      state.commandMessage = (current ? 'Выбрали другое оформление: ' : 'Добавили к подарку: ') + item.name + '.';
      tabs.find(([role]) => role === category)?.[1].focus({preventScroll: true});
      verifyLiveCart();
    }

    function refresh() {
      panel.hidden = Boolean(cart.transfer);
      if (!panel.open || panel.hidden) return;
      const entry = catalog.get(category);
      for (const [role, tab] of tabs) tab.setAttribute('aria-pressed', String(role === category));
      options.replaceChildren();
      recovery.replaceChildren();
      sizing.hidden = true;
      if (!entry) return;

      options.setAttribute('aria-busy', String(entry.phase === 'loading'));
      if (entry.phase === 'loading') {
        status.textContent = 'Проверяем ассортимент ЛЭТУАЛЬ…';
        return;
      }
      const browse = shopLink(category);
      browse.textContent = 'Открыть поиск ЛЭТУАЛЬ';
      if (entry.phase === 'error') {
        status.textContent = 'Каталог не загрузился.';
        recovery.append(button('Повторить', () => load(true), 'outline'), browse);
        return;
      }
      if (!entry.items.length) {
        status.textContent = 'В каталоге не нашли подходящих товаров этой категории.';
        recovery.append(browse);
        return;
      }

      const current = cart.lines.find(line => line.active && line.item.category === category)?.item;
      const selected = activeItems().filter(item => item.category !== category);
      const room = cart.criteria.budget - total(selected, cart.criteria);
      const used = new Set(selected.map(productIdentity));
      const candidates = entry.items.filter(item => !used.has(productIdentity(item)));
      const fitting = candidates.filter(item => fitsBudget([...selected, item], cart.criteria))
        .sort((a, b) => Number(giftStyleMatches(b, cart.giftStyle)) - Number(giftStyleMatches(a, cart.giftStyle)));
      if (!fitting.length) {
        status.textContent = room <= 0 ? 'Бюджет подарка исчерпан.' : candidates.length
          ? 'Доступно ' + cash(room) + ', а товары этой категории стоят от ' + cash(candidates[0].price) + '.'
          : 'Эти товары уже входят в набор.';
        return;
      }

      status.textContent = 'На оформление доступно ' + cash(room) + ' до доставки.';
      sizing.hidden = category !== 'giftBox';
      for (const item of fitting.slice(0, 5)) {
        const row = element('li', undefined, 'gift-extras-option');
        const link = shopLink(category, item);
        link.className = 'gift-extras-product';
        link.replaceChildren();
        const photo = image(item, 'gift-extras-photo');
        if (photo) link.append(photo);
        const description = element('span', productName(item));
        if (giftStyleMatches(item, cart.giftStyle)) {
          description.append(element('small', 'Подходит по оформлению', 'gift-extras-match'));
        }
        link.append(description);
        const already = current && productIdentity(current) === productIdentity(item);
        const action = button(already ? 'В наборе' : current ? 'Заменить' : 'Добавить',
          () => choose(item, entry.items), 'outline gift-extras-action');
        action.disabled = Boolean(already || cart.detailBusy || cart.transfer);
        action.setAttribute('aria-label', action.textContent + ': ' + item.name);
        row.append(link, element('strong', cash(already ? current.price : item.price)), action);
        options.append(row);
      }
    }

    async function load(retry = false) {
      const role = category;
      if (!retry && catalog.has(role)) {
        refresh();
        return;
      }
      catalog.set(role, {phase: 'loading'});
      refresh();
      try {
        const items = await loadLiveCategory(role, {
          ...cart.criteria, rose: false, fragrance: false, ingredients: [], scentTerm: null,
          focusNote: null, attributes: [], searchTerms: undefined
        });
        const unique = new Map();
        for (const item of items.toSorted((a, b) => a.price - b.price)) {
          const identity = productIdentity(item);
          if (!unique.has(identity)) unique.set(identity, item);
        }
        catalog.set(role, {phase: 'success', items: [...unique.values()]});
      } catch {
        catalog.set(role, {phase: 'error'});
      }
      if (state.cart === cart && category === role) refresh();
    }

    const body = element('div', undefined, 'gift-extras-body');
    body.append(renderGiftStyles(cart.giftStyle, style => {
      cart.giftStyle = style;
      cart.giftStyleSelected = true;
      refresh();
      rememberPicker();
    }));
    body.append(controls, status, options, sizing, recovery);
    panel.append(summary, body);
    panel.addEventListener('toggle', () => {
      if (panel.open && state.cart === cart && !cart.transfer) load();
    });
    giftExtrasPanels.set(cart, {panel, refresh});
    if (requested) panel.open = true;
    return panel;
  }
