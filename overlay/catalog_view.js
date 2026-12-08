  const catalogArea = element('section', undefined, 'related-products unified-catalog');
  let catalogFeed;

  function catalogSourceTerm(criteria) {
    if (criteria.literalSearch) return criteria.catalogQuery || criteria.originalQuery;
    if (state.categoryFilter) return criteria.searchTerms?.[state.categoryFilter] || liveSearchTerms[state.categoryFilter];
    return criteria.catalogQuery || criteria.searchTerms?.[criteria.categories[0]] || liveSearchTerms[criteria.categories[0]];
  }

  function catalogAllowed(item, criteria) {
    const enforceBudget = state.intent !== 'product' || !criteria.budgetAssumed;
    if (reason(item, criteria) || enforceBudget && (!Number.isFinite(item.price) || !fitsBudget([item], criteria))) return false;
    if (state.intent !== 'product') return true;
    const text = [item.name, item.description].filter(Boolean).join('. ');
    return (criteria.literalSearch || criteria.categories.includes(item.category)) &&
      (!criteria.light || item.category !== 'cream' || item.light || searchTextureRules.light.match.test(catalogNormalize(text))) &&
      (criteria.attributes || []).every(attribute => attribute.match.test(text));
  }

  function newCatalogFeed(criteria, previous = catalogFeed) {
    const sameQuery = previous?.request === state.request;
    const seed = catalogSourceTerm(criteria);
    const term = [seed, state.brandFilter].filter(Boolean).join(' ');
    const category = criteria.literalSearch ? null : state.categoryFilter ||
      (state.intent === 'product' && criteria.categories.length === 1 ? criteria.categories[0] : null);
    const source = term && !criteria.ingredients?.length && !criteria.scentTerm ? liveSearchUrl(category, [], term) : null;
    const additionalSearches = source ? criteria.categories.flatMap(role => {
      if (category && role !== category) return [];
      const terms = [criteria.searchTerms?.[role], ...(criteria.alternativeSearches?.[role] || [])];
      return [...new Set(terms)].filter(term => term && term !== seed).map(term => ({category: role, term}));
    }) : [];
    return {request: state.request, category, source, items: [], categories: [], groups: [], next: '', busy: false,
      nativeFiltered: false, error: false, maxPrice: sameQuery ? previous.maxPrice : '', minPrice: sameQuery ? previous.minPrice : '',
      sort: sameQuery ? previous.sort : 'default', stock: sameQuery && previous.stock, browsed: new Set(), morePages: [],
      noteStates: sameQuery ? previous.noteStates : new Map(), openGroups: sameQuery ? previous.openGroups : new Map(),
      filtersOpen: sameQuery && previous.filtersOpen, filterTerm: sameQuery ? previous.filterTerm : '',
      additionalSearches, alternatives: [...additionalSearches]};
  }

  function openCatalogSource(feed, criteria, url, {append = false, action, category = feed.category, native = false, alternate = false} = {}) {
    if (!url || feed.busy) return;
    feed.busy = true;
    feed.error = false;
    const source = new URL(url);
    if (!append || alternate && source.pathname === '/search') {
      if (!append) source.pathname = '/search';
      if (feed.sort !== 'default' && feed.sort !== 'rating_count') source.searchParams.set('sort', feed.sort);
      else source.searchParams.delete('sort');
      if (feed.stock) source.searchParams.set('f.stockAvailability.s', '1');
      else source.searchParams.delete('f.stockAvailability.s');
    }
    const read = async () => {
      try {
        const page = await readCatalogPage(source, category, action);
        if (catalogFeed !== feed || state.request !== feed.request) return;
        if (action?.expand) {
          const expanded = page.groups.find(group => group.title === action.group);
          if (expanded) feed.groups = feed.groups.map(group => group.title === expanded.title ? expanded : group);
          return;
        }
        if (append) feed.items.push(...page.items);
        else {
          feed.items = page.items;
          feed.browsed.clear();
        }
        if (!alternate) feed.url = page.url;
        feed.browsed.add(source.href);
        if (page.url) feed.browsed.add(page.url);
        const next = page.next && !feed.browsed.has(page.next) ? page.next : '';
        if (alternate) {
          if (next) feed.morePages.push({href: next, category});
        } else {
          feed.next = next;
        }
        if (!append) {
          feed.categories = page.categories;
          feed.groups = page.groups;
          feed.total = page.total;
          if (action?.category) feed.activeCategory = page.categories.some(entry => entry.active && entry.href === action.category &&
            !/^все категории$/i.test(entry.name));
          feed.nativeFiltered = native && Boolean(feed.activeCategory || [...new URL(page.url).searchParams.keys()].some(key =>
            key.startsWith('f.') && key !== 'f.stockAvailability.s'));
          feed.alternatives = [...feed.additionalSearches];
          feed.morePages = [];
        }
      } catch {
        if (catalogFeed !== feed || state.request !== feed.request) return;
        feed.error = {url: source.href, append, action, category, native, alternate};
      } finally {
        feed.busy = false;
        if (!feed.loadingMore && catalogFeed === feed && state.request === feed.request && catalogArea.isConnected) paintCatalog(criteria, feed);
      }
    };
    return read();
  }

  function renderUnifiedCatalog(criteria) {
    if (catalogFeed?.request !== state.request) {
      catalogFeed = newCatalogFeed(criteria);
      openCatalogSource(catalogFeed, criteria, catalogFeed.source);
    }
    selectionResults.append(catalogArea);
    paintCatalog(criteria, catalogFeed);
  }

  function mergeCatalogCandidate(previous, current) {
    return {...previous, ...current,
      photo: current.photo || previous.photo,
      description: current.description || previous.description,
      variant: current.variant || previous.variant,
      rating: current.rating || previous.rating,
      ratingCount: current.ratingCount ?? previous.ratingCount
    };
  }

  function catalogCandidates(feed) {
    const native = new Map();
    for (const item of feed.items) {
      const key = productIdentity(item);
      const previous = native.get(key);
      native.set(key, previous ? mergeCatalogCandidate(previous, item) : item);
    }
    for (const item of state.liveItems) {
      const key = productIdentity(item);
      const listed = native.get(key);
      if (!listed) {
        if (!feed.nativeFiltered && !feed.stock) native.set(key, item);
        continue;
      }
      native.set(key, mergeCatalogCandidate(item, listed));
    }
    return [...native.values()];
  }

  function paintCatalog(criteria, feed) {
    const query = criteria.originalQuery || state.query;
    const available = catalogCandidates(feed).filter(item => catalogAllowed(item, criteria));
    let selected = available.filter(item => matchesCatalogFilters(item, feed));
    if (/^price_/.test(feed.sort)) {
      const direction = feed.sort === 'price_asc' ? 1 : -1;
      selected.sort((a,b) => Number(a.price == null) - Number(b.price == null) || (a.price - b.price) * direction);
    }
    else if (feed.sort === 'rating') selected.sort((a,b) => ratingValue(b) - ratingValue(a));
    else if (feed.sort === 'rating_count') selected.sort((a,b) => (b.ratingCount ?? -1) - (a.ratingCount ?? -1));
    else if (feed.sort === 'default' && state.intent === 'product') selected = rankCatalogItems(selected, query, criteria);
    else if (feed.sort === 'default' && !feed.nativeFiltered && !feed.stock) {
      const rank = new Map(state.liveItems.map((item, index) => [productIdentity(item), index]));
      selected.sort((a,b) => (rank.get(productIdentity(a)) ?? Infinity) - (rank.get(productIdentity(b)) ?? Infinity));
    }

    const header = element('div', undefined, 'unified-catalog-header');
    if (state.intent !== 'product') header.append(element('h2', 'Товары по запросу'));
    const fullCount = criteria.literalSearch && criteria.budgetAssumed && !state.categoryFilter && !state.brandFilter && !feed.minPrice && !feed.maxPrice &&
      !feed.stock && feed.total > selected.length ? ' из ' + feed.total.toLocaleString('ru-RU') : '';
    if (selected.length) {
      const count = fullCount && hasMoreCatalog(feed) ? `Показано ${selected.length}${fullCount}`
        : `Карточек: ${selected.length.toLocaleString('ru-RU')}`;
      header.append(element('span', count, 'catalog-count'));
    }
    const previousFocus = catalogArea.getRootNode().activeElement?.dataset.catalogControl;
    const toolbar = element('div', undefined, 'unified-catalog-tools');
    function setFiltersOpen(open) {
      feed.filtersOpen = open;
      toggle.setAttribute('aria-expanded', String(open));
      sidebar.dataset.open = String(open);
    }
    const toggle = button('Фильтры', () => setFiltersOpen(!feed.filtersOpen), 'catalog-filter-toggle');
    toggle.dataset.catalogControl = 'toggle';
    toggle.setAttribute('aria-controls', 'sobrano-catalog-filters');
    toggle.setAttribute('aria-expanded', String(Boolean(feed.filtersOpen)));
    toolbar.append(toggle);
    const sort = select([['default','По запросу'], ['price_asc','Сначала дешевле'], ['price_desc','Сначала дороже'],
      ['rating','По рейтингу'], ['reviews','По отзывам'], ['rating_count','По числу оценок']], feed.sort);
    sort.dataset.catalogControl = 'sort';
    sort.setAttribute('aria-label', 'Сортировка товаров');
    sort.addEventListener('change', () => {
      if (feed.busy || feed.loadingMore) {
        sort.value = feed.sort;
        return;
      }
      feed.sort = sort.value;
      if (feed.sort !== 'rating_count') openCatalogSource(feed, criteria, feed.url || feed.source, {native:feed.nativeFiltered});
      paintCatalog(criteria, feed);
    });
    toolbar.append(filterField('Сортировка', sort));
    header.append(toolbar);

    const sidebar = renderCatalogSidebar(criteria, feed, available, () => {
      setFiltersOpen(false);
      toggle.focus({preventScroll:true});
      catalogArea.scrollIntoView({block:'start'});
    });
    const layout = element('div', undefined, 'unified-catalog-layout');
    const results = element('div', undefined, 'unified-catalog-results');

    const cards = element('div', undefined, 'product-grid');
    const cardCriteria = state.intent === 'product' ? {...criteria, originalQuery: query} : criteria;
    for (const item of selected) {
      const card = productCard(item, cardCriteria, feed.noteStates);
      if (state.intent === 'product') {
        const inCart = state.cart?.lines.some(line => line.active && productIdentity(line.item) === productIdentity(item));
        if (item.available !== false) {
          const add = button(inCart ? 'В подборке' : 'В подборку', () => addProduct(item, criteria), 'product-action');
          add.disabled = Boolean(inCart);
          card.append(add);
        }
      }
      cards.append(card);
    }
    layout.append(sidebar, results);
    if (state.productMessage && state.intent === 'product') results.append(element('p', state.productMessage, 'product-message'));
    if (selected.length) results.append(cards);
    else if (!feed.busy && !feed.loadingMore && !feed.error) {
      const message = hasMoreCatalog(feed) ? 'На загруженных страницах подходящих товаров пока нет.' : 'По этим условиям товаров пока нет.';
      results.append(element('p', message, 'muted'));
    }
    const busy = feed.busy || feed.loadingMore;
    results.setAttribute('aria-busy', String(busy));
    if (busy) {
      const loading = element('p', 'Загружаем товары…', 'catalog-status');
      loading.setAttribute('role','status');
      results.append(loading);
    } else if (feed.error) {
      const {url, ...options} = feed.error;
      results.append(button('Повторить загрузку товаров', () => {
        openCatalogSource(feed, criteria, url, options);
        paintCatalog(criteria, feed);
      }, 'outline more-products'));
    } else if (hasMoreCatalog(feed)) {
      results.append(button('Показать ещё товары', () => loadMoreCatalog(criteria, feed, selected),
        'outline more-products'));
    }
    catalogArea.replaceChildren(header, layout);
    if (previousFocus) {
      [...catalogArea.querySelectorAll('[data-catalog-control]')].find(node => node.dataset.catalogControl === previousFocus)
        ?.focus({preventScroll:true});
    }
  }

  function renderCatalogSidebar(criteria, feed, available, closeFilters) {
    const sidebar = element('aside', undefined, 'unified-sidebar');
    sidebar.id = 'sobrano-catalog-filters';
    sidebar.dataset.open = String(Boolean(feed.filtersOpen));
    sidebar.setAttribute('aria-label', 'Фильтры товаров');
    const blocked = () => feed.busy || feed.loadingMore;
    const apply = action => {
      if (openCatalogSource(feed, criteria, feed.url || feed.source, {action, native:true})) {
        sidebar.setAttribute('aria-busy', 'true');
      }
    };
    const top = element('div', undefined, 'unified-sidebar-top');
    top.append(element('h3', 'Фильтры'));
    top.append(button('Сбросить фильтры', () => {
      state.categoryFilter = '';
      state.brandFilter = '';
      feed.minPrice = feed.maxPrice = '';
      feed.stock = false;
      resetCatalog(criteria);
    }, 'text-button clear-catalog-filters'));
    sidebar.append(top);

    if (feed.categories.length) {
      const categories = element('nav', undefined, 'unified-categories');
      categories.setAttribute('aria-label', 'Категории каталога');
      for (const entry of feed.categories) {
        const control = button(entry.name, () => {
          if (blocked() || entry.active) return;
          state.categoryFilter = '';
          apply({category:entry.href});
        }, 'unified-category');
        control.dataset.catalogControl = 'category:' + entry.href;
        if (entry.active) control.setAttribute('aria-current', 'true');
        categories.append(control);
      }
      sidebar.append(categories);
    }
    const categoryValues = [...new Set([...criteria.categories, ...available.map(item => item.category)])];
    if (categoryValues.length > 1) {
      const control = select([['', 'Все направления'], ...categoryValues.map(key => [key, categoryName(key)])], state.categoryFilter);
      control.dataset.catalogControl = 'local-category';
      control.setAttribute('aria-label', 'Категория');
      control.addEventListener('change', () => {
        state.categoryFilter = control.value;
        resetCatalog(criteria);
      });
      sidebar.append(filterField(feed.categories.length ? 'Направление подбора' : 'Категория', control));
    }
    const brandGroup = feed.groups.find(group => group.title === 'Бренды');
    const brands = [...new Set([...available.map(item => item.brand), state.brandFilter].filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'ru'));
    if ((!brandGroup || state.brandFilter) && brands.length > 1) {
      const control = select([['', 'Все бренды'], ...brands.map(brand => [brand, brand])], state.brandFilter);
      control.dataset.catalogControl = 'local-brand';
      control.setAttribute('aria-label', 'Бренд');
      control.addEventListener('change', () => {
        state.brandFilter = control.value;
        resetCatalog(criteria);
      });
      sidebar.append(filterField('Бренд', control));
    }

    const price = element('fieldset', undefined, 'unified-price');
    price.append(element('legend', 'Цена, ₽'));
    for (const [title, key] of [['От', 'minPrice'], ['До', 'maxPrice']]) {
      const input = element('input');
      input.type = 'number';
      input.min = '0';
      input.inputMode = 'numeric';
      input.value = feed[key];
      input.dataset.catalogControl = key;
      input.setAttribute('aria-label', 'Цена ' + title.toLowerCase() + ', ₽');
      input.addEventListener('change', () => {
        if (!input.reportValidity()) return;
        feed[key] = input.value;
        paintCatalog(criteria, feed);
      });
      price.append(filterField(title, input));
    }
    sidebar.append(price);
    if (feed.source) {
      const stock = choice('Есть в наличии', feed.stock);
      stock.input.dataset.catalogControl = 'stock';
      stock.input.addEventListener('change', () => {
        if (blocked()) {
          stock.input.checked = feed.stock;
          return;
        }
        feed.stock = stock.input.checked;
        feed.morePages = [];
        openCatalogSource(feed, criteria, feed.url || feed.source, {native:feed.nativeFiltered});
        paintCatalog(criteria, feed);
      });
      sidebar.append(stock.wrapper);
    }
    if (feed.groups.length) sidebar.append(renderNativeFacets(feed, apply, blocked));
    sidebar.append(button('Показать товары', closeFilters, 'catalog-filter-toggle catalog-filter-close'));
    return sidebar;
  }

  function renderNativeFacets(feed, apply, blocked) {
    const nativeChoices = element('div', undefined, 'unified-native-facets');
    const search = element('input', undefined, 'unified-filter-search');
    search.type = 'search';
    search.placeholder = 'Поиск по фильтрам';
    search.value = feed.filterTerm;
    search.setAttribute('aria-label', 'Поиск по фильтрам');
    search.dataset.catalogControl = 'facet-search';
    nativeChoices.append(search);
    const searchEmpty = element('p', 'Среди загруженных фильтров совпадений нет.', 'muted');
    searchEmpty.hidden = true;
    const facets = [];
    for (const group of feed.groups) {
      const details = element('details', undefined, 'native-facet');
      const defaultOpen = Boolean(group.range.length || group.options.some(option => option.checked));
      if (!feed.openGroups.has(group.title)) feed.openGroups.set(group.title, defaultOpen);
      details.open = feed.openGroups.get(group.title);
      const summary = element('summary', group.title);
      summary.dataset.catalogControl = 'facet:' + group.title;
      details.addEventListener('toggle', () => {
        if (!feed.filterTerm) feed.openGroups.set(group.title, details.open);
      });
      details.append(summary);
      const controls = [];
      if (group.range.length) {
        const range = element('div', undefined, 'unified-native-range');
        group.range.forEach((value, index) => {
          const label = index ? 'До' : 'От';
          const input = element('input');
          input.type = 'number';
          input.inputMode = 'numeric';
          input.min = value.min;
          input.max = value.max;
          input.placeholder = value.placeholder;
          input.value = value.value;
          input.dataset.catalogControl = group.title + ':' + index;
          input.setAttribute('aria-label', group.title + ' — ' + label.toLowerCase());
          input.addEventListener('change', () => {
            if (blocked()) {
              input.value = value.value;
              return;
            }
            if (input.value !== value.value && input.reportValidity()) apply({group:group.title, range:{index, value:input.value}});
          });
          range.append(filterField(label, input));
        });
        details.append(range);
      }
      if (group.options.length) {
        const options = element('div', undefined, 'native-facet-options');
        for (const option of group.options) {
          const control = choice(option.name, option.checked);
          control.input.dataset.catalogControl = group.title + ':' + option.name;
          control.input.addEventListener('change', () => {
            if (blocked()) {
              control.input.checked = option.checked;
              return;
            }
            apply({group:group.title, name:option.name});
          });
          options.append(control.wrapper);
          controls.push({wrapper:control.wrapper, name:catalogNormalize(option.name)});
        }
        details.append(options);
      }
      if (group.more) {
        const expand = button('Показать все варианты', () => {
          if (blocked()) return;
          expand.disabled = true;
          apply({group:group.title, expand:true});
        }, 'text-button native-facet-more');
        details.append(expand);
      }
      nativeChoices.append(details);
      facets.push({details, group, controls});
    }
    nativeChoices.append(searchEmpty);
    function matchFilters() {
      const query = catalogNormalize(feed.filterTerm).trim();
      let shown = 0;
      for (const {details, group, controls} of facets) {
        const titleMatches = !query || catalogNormalize(group.title).includes(query);
        for (const {wrapper, name} of controls) wrapper.hidden = !titleMatches && !name.includes(query);
        details.hidden = !titleMatches && controls.every(({wrapper}) => wrapper.hidden);
        if (!details.hidden) shown++;
        details.open = query ? !details.hidden : feed.openGroups.get(group.title);
      }
      searchEmpty.hidden = shown > 0;
    }
    search.addEventListener('input', () => {
      feed.filterTerm = search.value;
      matchFilters();
    });
    matchFilters();
    return nativeChoices;
  }

  function matchesCatalogFilters(item, feed) {
    return (!state.categoryFilter || item.category === state.categoryFilter) &&
      (!state.brandFilter || item.brand.localeCompare(state.brandFilter, 'ru', {sensitivity:'base'}) === 0) &&
      (!(feed.minPrice || feed.maxPrice) || Number.isFinite(item.price)) &&
      (!feed.minPrice || item.price >= Number(feed.minPrice)) && (!feed.maxPrice || item.price <= Number(feed.maxPrice)) &&
      (!feed.stock || item.available !== false);
  }

  function hasMoreCatalog(feed) {
    return feed.next || feed.alternatives.length || feed.morePages.length;
  }

  async function loadMoreCatalog(criteria, feed, selected) {
    if (feed.busy || feed.loadingMore) return;
    feed.loadingMore = true;
    paintCatalog(criteria, feed);
    const visible = new Set(selected.map(productIdentity));
    try {
      for (let attempt = 0; attempt < 3 && hasMoreCatalog(feed); attempt++) {
        const useAlternate = (!feed.next || feed.alternateTurn) && (feed.alternatives.length || feed.morePages.length);
        feed.alternateTurn = !feed.alternateTurn;
        const query = useAlternate && feed.alternatives.shift();
        const page = useAlternate && !query && feed.morePages.shift();
        const url = query ? liveSearchUrl(query.category, [], [query.term, state.brandFilter].filter(Boolean).join(' '))
          : page ? page.href : feed.next;
        if (query && feed.url) {
          for (const [key, value] of new URL(feed.url).searchParams) {
            if (key === 'N' || (feed.activeCategory && key === 'category') || key.startsWith('f.')) url.searchParams.append(key, value);
          }
        }
        await openCatalogSource(feed, criteria, url, {
          append: true, category: query?.category || page?.category || feed.category, alternate: Boolean(useAlternate)
        });
        if (catalogFeed !== feed || state.request !== feed.request || feed.error || catalogCandidates(feed).some(item =>
          !visible.has(productIdentity(item)) && catalogAllowed(item, criteria) && matchesCatalogFilters(item, feed))) break;
      }
    } finally {
      feed.loadingMore = false;
      if (catalogFeed === feed && state.request === feed.request && catalogArea.isConnected) paintCatalog(criteria, feed);
    }
  }

  function filterField(title, control) {
    const field = element('label', undefined, 'unified-filter-field');
    field.append(element('span', title), control);
    return field;
  }

  function resetCatalog(criteria) {
    const previous = catalogFeed;
    catalogFeed = newCatalogFeed(criteria, previous);
    openCatalogSource(catalogFeed, criteria, catalogFeed.source);
    paintCatalog(criteria, catalogFeed);
  }
