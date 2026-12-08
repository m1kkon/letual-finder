(async () => {
  'use strict';
  if (!['https://www.letu.ru', 'https://letu.ru'].includes(location.origin)) return;
  if (globalThis.letuStudyBasket) {
    globalThis.letuStudyBasket.open();
    return;
  }
  const bootstrap = {open() {}};
  globalThis.letuStudyBasket = bootstrap;

  /*__ENGINE__*/
  /*__LIVE_CATALOG__*/
  const skin = /*__STYLE__*/;
  const loadingArt = /*__LOADING_ART__*/;
  const giftStylesArt = /*__GIFT_STYLES_ART__*/;
  const storageKey = 'sobrano-shopping-preferences-v1';
  const examples = {
    routine: 'Собери крем, сыворотку и бальзам до 5 000 ₽',
    gift: 'Собери подарок маме с ароматом розы до 2 500 ₽',
    product: 'Подбери сыворотку с витамином C до 2 000 ₽'
  };
  let saved;
  try { saved = (await chrome.storage.local.get(storageKey))[storageKey] || {}; }
  catch { saved = {}; }

  async function savePreferences(values) {
    try {
      await chrome.storage.local.set({[storageKey]: values});
      saved = values;
      return true;
    } catch {
      return false;
    }
  }

  const state = {
    criteria: {...initial}, error: '', view: 'selection',
    intent: 'basket', cart: null, commandMessage: '', editing: null,
    productMessage: '',
    liveItems: [], liveMissing: [], liveBusy: false, liveRetrying: false, assembling: false, request: 0,
    query: '', planning: false, gift: false, giftStyle: '', giftStyleSelected: false, revealedOffers: new Set(),
    categoryFilter: '', brandFilter: '', offerDrafts: new Map()
  };
  const nativeSearchField = 'input[data-at="header-search-input"]';
  const searchInputSelector = 'form#search-form ' + nativeSearchField;
  const categoryName = key => giftCategoryNames[key] || giftExtras[key] || categories[key] || state.criteria.categoryNames?.[key] || 'Другие товары';
  const maleAudience = text => /мужск|мужчин|(?:для|под)\s+парня|парню|брату|папе|для\s+папы/i.test(text);

  const giftPatterns = {
    roseHand: 'крем[а-я]*\\s+для\\s+рук', roseShower: 'гел[а-я]+\\s+для\\s+душа',
    roseBody: 'крем[а-я]*\\s+для\\s+тела', roseBath: 'сол[ьию](?![а-я])', roseCandle: 'свеч[а-я]*'
  };
  const explicitGiftPatterns = {...giftPatterns, perfume: patterns.perfume, deodorant: patterns.deodorant,
    aftershave: patterns.aftershave, cream: 'крем[а-я]*\\s+для\\s+лица', serum: patterns.serum, spf: patterns.spf,
    diffuser: 'диффузор[а-я]*', roomSpray: 'спре[йяею]*\\s+(?:для дома|для текстиля|для белья)', homeSachet: 'саше',
    makeupPouch: 'косметичк[а-я]*', lipCare: 'бальзам[а-я]*\\s+для\\s+губ'};
  const categoryExclusionPatterns = Object.entries({...patterns, ...explicitGiftPatterns}).map(([key, pattern]) =>
    [key, new RegExp('^(?:' + pattern + ')(?![\\p{L}\\p{N}])', 'iu')]);
  const exclusionGroups = [
    [/^(?:уход[а-я]*|средств[а-я]*|косметик[а-я]*)\s+для\s+душа(?!\p{L})/iu, ['roseShower', 'showerCare']],
    [/^(?:уход[а-я]*|средств[а-я]*|косметик[а-я]*)\s+(?:для\s+тела|за\s+телом)(?!\p{L})/iu,
      ['roseBody', 'balm', 'roseShower', 'roseBath', 'showerCare', 'bodyCare']],
    [/^декоративн[а-я]*\s+косметик/iu, ['lipstick', 'mascara']]
  ];
  const searchFinishPreference = /^(?:липк|блеск|жирн|пл[её]нк|утяжел|скатыван|комочк|склеив|бел[а-я]*\s+(?:след|нал[её]т)|эффект[а-я]*\s+маск)/i;

  function categoryExclusions(phrase) {
    return exclusionGroups.find(([pattern]) => pattern.test(phrase))?.[1] ||
      categoryExclusionPatterns.filter(([, pattern]) => pattern.test(phrase)).map(([key]) => key);
  }

  function exclusionPhrases(text) {
    return Array.from(text.matchAll(/(?<![\p{L}\p{N}])(?:без|исключи|не добавляй|кроме|убери)\s+([^,.;!?]+)/giu),
      ([, phrase]) => phrase.trim());
  }

  function localProductTerm(text) {
    return text.split(/(?<![\p{L}\p{N}])(?:без|кроме|исключи|убери)\s+/iu)[0]
      .replace(budgetAmount, ' ').replace(/\s*(?:₽|(?<!\p{L})руб(?:лей|ля)?\.?(?!\p{L}))/giu, ' ')
      .replace(/^(?:(?:пожалуйста|хочу|ищу|нужен|нужна|нужно|нужны|подбери|найди)[\s,]+)+/iu, '')
      .replace(/[,.;!?]+\s*$/u, '').replace(/\s+/gu, ' ').trim();
  }

  function requiredGiftCategories(text) {
    const required = text.split(/(?:если\s+(?:хватит|влезет|останется|получится)|по возможности|необязательно|можно добавить)/i)[0]
      .split(/[,.!?;]+|\s+(?:и|но)\s+/i)
      .filter(part => !/(?:^|\s)(?:без|кроме|исключи|не нужно|не любит|терпеть не может|не хочу)(?=\s)/i.test(part))
      .filter(part => !/(?:^|\s)(?:любит|обычно|пользуется|предпочитает)(?=\s)/i.test(part) ||
        /нужн|хочу|добавь|положи|обязательно/i.test(part)).join(' ');
    return Object.entries(explicitGiftPatterns)
      .filter(([, pattern]) => new RegExp(pattern, 'i').test(required))
      .map(([role]) => role);
  }

  function giftNote(text) {
    const positive = text.split(/[,.!?;]+|\s+(?:и|но)\s+/i)
      .filter(part => !/(?:^|\s)(?:без|не любит|не хочу|избегай|терпеть не может)(?=\s)/i.test(part)).join(' ');
    return Object.entries(scentPatterns).find(([, pattern]) => pattern.test(positive))?.[0];
  }

  function giftCriteria(criteria, text) {
    const homeContext = homeGiftContext.test(text);
    const excluded = [...new Set([...exclusionPhrases(text).flatMap(categoryExclusions),
      ...Object.entries({...patterns, ...explicitGiftPatterns}).filter(([, pattern]) =>
        new RegExp('не нужно\\s+(?:' + pattern + ')|(?:' + pattern + ')\\s+уже есть', 'i').test(text)).map(([key]) => key)])];
    const required = requiredGiftCategories(text).filter(role => !excluded.includes(role));
    if (homeContext && !/спа|ванн|душ|брить|дезодорант|уход за телом/i.test(text)) {
      excluded.push(...['roseBath', 'roseShower', 'roseBody', 'deodorant', 'aftershave'].filter(key => !required.includes(key)));
    }
    const explicitPriority = requestedPriority(text);
    const male = maleAudience(text) || giftTone(text) === 'him';
    const note = giftNote(text);
    const context = giftContexts.find(entry => entry.searchTerms && entry.matches.test(text));
    if (criteria.ai && context && !required.length && !criteria.fragrance && !criteria.ingredients?.length &&
        !/только|ничего (?:другого|больше)/i.test(text)) {
      const terms = {...context.searchTerms};
      const localRecipes = contextRecipes(context, text);
      const contextualRoles = recipeRoles(localRecipes);
      const modelRoles = new Map();
      const names = {...criteria.categoryNames, ...context.searchTerms};
      const options = {};
      for (const [key, term] of Object.entries(criteria.searchTerms)) {
        const same = Object.keys(terms).find(role => terms[role].toLowerCase() === term.toLowerCase() ||
          key.startsWith('catalog') && role.startsWith('catalog') &&
          terms[role].toLowerCase().split(' ')[0] === term.toLowerCase().split(' ')[0]);
        const role = same || (!terms[key] ? key : key.startsWith('catalog') &&
          Object.keys(liveSearchTerms).find(slot => slot.startsWith('catalog') && !terms[slot]));
        if (!role || !contextualRoles.includes(role) && !same &&
            new Set([...contextualRoles, ...modelRoles.values()]).size >= 10) continue;
        modelRoles.set(key, role);
        terms[role] ||= term;
        if (role.startsWith('catalog')) names[role] = terms[role];
        const variants = [...new Set([...(options[role] || []), term, ...(criteria.alternativeSearches?.[key] || [])])]
          .filter(value => value.toLowerCase() !== terms[role].toLowerCase());
        if (variants.length) options[role] = variants;
      }
      const modelRecipes = criteria.giftSets.filter(recipe => recipe.categories.every(role => modelRoles.has(role)))
        .map(recipe => ({...recipe, categories: recipe.categories.map(role => modelRoles.get(role))}));
      criteria = {...criteria, contextual: true, giftSets: [...localRecipes, ...modelRecipes],
        categories: [...new Set([...contextualRoles, ...modelRoles.values()])],
        categoryNames: names, searchTerms: terms, alternativeSearches: options, catalogQuery: context.catalogQuery};
    }
    const giftScentEverywhere = Boolean(note && /(?:все\s+(?:товары|позиции|средства)|кажд[а-я]*\s+(?:товар|позици|средств)|вс[её])\s+(?:должн[а-я]*\s+быть\s+)?(?:с\s|пахн)/i.test(text));
    const homeOnly = criteria.categories.every(role => homeGiftRoles.includes(role));
    const homeAlternatives = !context && (criteria.ai || homeContext) && (homeOnly || homeContext) && !criteria.fragrance &&
      !/только|ничего (?:другого|больше)/i.test(text);
    const useFragranceSets = !criteria.ai && !criteria.contextual && criteria.budget >= 7000 && required.length < 3 && !criteria.fragrance;
    const onlyRequired = required.length > 0 && /только|ничего (?:другого|больше)/i.test(text);
    const roles = [...new Set([...required, ...criteria.categories, ...(homeAlternatives ? homeGiftRoles : []),
      ...(useFragranceSets ? ['perfume'] : [])])]
      .filter(role => (!onlyRequired || required.includes(role)) && !excluded.includes(role) && (!role.startsWith('catalog') ||
        !excluded.some(key => liveCategoryPatterns[key]?.test(criteria.searchTerms?.[role] || ''))));
    const forcePerfumeNote = note && roles.includes('perfume');
    const terms = {...criteria.searchTerms};
    for (const key of roles) {
      if (!terms[key]) {
        terms[key] = male && mensGiftSearch[key] || liveSearchTerms[key];
        if (!criteria.rose && Object.hasOwn(giftCategories, key)) terms[key] = terms[key]?.replace(/ роза$/, '');
        if (note && !criteria.rose && Object.hasOwn(giftCategories, key) && !male) terms[key] += ' ' + note;
        if (note && (homeGiftRoles.includes(key) || key === 'perfumeMini') && !scentPatterns[note].test(terms[key] || '')) {
          terms[key] += ' ' + note;
        }
      }
    }
    if (note && context && roles.includes('roseCandle') && !matchesScent({name: terms.roseCandle}, note)) {
      terms.roseCandle = 'свеча ' + note;
    }
    if (forcePerfumeNote && !scentPatterns[note].test(terms.perfume || '')) {
      const base = male ? 'духи мужские' : 'парфюмерная вода';
      terms.perfume = base + ' ' + note;
    }
    const recipes = [...(criteria.giftSets || giftSets)];
    if (homeAlternatives) recipes.push(...homeGiftRecipes.slice(0, 2));
    if (useFragranceSets && !male) recipes.push(...fragranceGiftSets);
    const negative = text.split(/[,.!?;]+|\s+(?:и|но)\s+/i)
      .filter(part => /(?:^|\s)(?:без|не любит|не хочу|избегай|терпеть не может)(?=\s)/i.test(part)).join(' ');
    const avoidedNotes = Object.entries(scentPatterns).filter(([, pattern]) => pattern.test(negative)).map(([key]) => key);
    const scentRequired = giftScentEverywhere || /(?:подарок|набор)\s+с\s+(?:ароматом|запахом)|(?:нужен|хочу|добавь|обязательно)\s+(?:аромат|запах)/i.test(text);
    const giftScentPreferred = Boolean(note && !scentRequired && (context ||
      /(?:люб[яию]|обожа|предпочита)/i.test(text)));
    return {...criteria, male, categories: roles, excludedCategories: excluded, requiredCategories: required, onlyRequired, searchTerms: terms,
      fallbackSearches: context?.fallbackSearches,
      giftSets: recipes.filter(recipe => recipe.categories.every(role => roles.includes(role))), avoidedNotes,
      giftScent: note, giftScentPreferred, giftScentEverywhere,
      focusCategory: forcePerfumeNote ? 'perfume' : '', focusNote: forcePerfumeNote ? note : '',
      priority: explicitPriority};
  }
  const shopTerms = {
    cream: 'Крем для лица', serum: 'Сыворотка для лица', balm: 'Бальзам для тела',
    cleanser: 'Пенка для умывания', spf: 'Солнцезащитный крем'
  };
  const labels = {cream: 'крем', serum: 'сыворотку', balm: 'бальзам', cleanser: 'пенку', spf: 'SPF',
    roseHand: 'крем для рук', roseShower: 'гель для душа', roseBody: 'крем для тела', roseBath: 'соль для ванны', roseCandle: 'свечу',
    perfume: 'парфюм', lipstick: 'помаду', mascara: 'тушь', deodorant: 'дезодорант', aftershave: 'средство после бритья'};
  const itemLabel = item => labels[item.category] || item.name;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, action, className = 'text-button') {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function label(text, control) {
    const node = element('label', undefined, 'field');
    node.append(element('span', text), control);
    return node;
  }

  function choice(text, checked) {
    const input = element('input');
    input.type = 'checkbox';
    input.checked = checked;
    const wrapper = element('label', undefined, 'check');
    wrapper.append(input, element('span', text));
    return {input, wrapper};
  }

  function select(options, current) {
    const input = element('select');
    for (const [value, text] of options) {
      const option = element('option', text);
      option.value = value;
      input.append(option);
    }
    input.value = current;
    return input;
  }

  function inputLine(value, placeholder, accessibleName, action, submitLabel) {
    const container = element('div', undefined, 'input-line');
    const input = element('input');
    input.type = 'text';
    input.value = value;
    input.placeholder = placeholder;
    input.maxLength = 350;
    input.setAttribute('aria-label', accessibleName);
    const submit = () => action(input.value);
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      submit();
    });
    container.append(input, button(submitLabel, submit, 'primary'));
    return {container, input};
  }

  function image(item, className, recover) {
    if (!item.photo) return null;
    const node = element('img', undefined, className);
    node.src = item.photo;
    node.alt = '';
    node.width = 144;
    node.height = 144;
    node.decoding = 'async';
    node.addEventListener('error', () => {
      const tile = node.closest('.set-preview-item');
      (tile || node).remove();
      recover?.();
    }, {once: true});
    return node;
  }

  function illustration(source, className) {
    const art = element('img', undefined, className);
    art.src = source;
    art.alt = '';
    art.decoding = 'async';
    return art;
  }

  function shopLink(category, item) {
    const node = element('a', 'На сайте', 'text-button');
    const url = new URL('/search', 'https://www.letu.ru');
    const term = state.criteria.searchTerms?.[category] || shopTerms[category] || liveSearchTerms[category];
    url.searchParams.set('Ntt', term);
    node.href = item?.href || url.href;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    node.setAttribute('aria-label', item?.href ? 'Открыть товар в ЛЭТУАЛЬ: ' + item.name : 'Открыть выдачу ЛЭТУАЛЬ: ' + term);
    return node;
  }

  const host = element('div');
  host.id = 'letu-study-panel';
  const root = host.attachShadow({mode: 'open'});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(skin);
  root.adoptedStyleSheets = [sheet];

  const section = element('section', undefined, 'surface');
  section.setAttribute('aria-label', 'Letual Finder · помощник покупок');
  const inner = element('div', undefined, 'wrap');
  section.append(inner);
  root.append(section);

  function mount() {
    const searchForm = document.querySelector('form#search-form');
    const siteMain = [...document.querySelectorAll('main, [role="main"]')]
      .find(node => !node.closest('header, form') && !node.contains(searchForm));
    if (siteMain) {
      if (host.parentElement !== siteMain) siteMain.prepend(host);
      return;
    }

    const header = searchForm?.closest('header') || document.querySelector('header');
    if (header && !header.closest('form')) {
      if (header.nextElementSibling !== host) header.after(host);
    } else if (!host.isConnected) {
      document.body.prepend(host);
    }
  }

  let initialSearchHandled = false;
  function open() {
    mount();
    host.hidden = false;
    if (!initialSearchHandled) {
      initialSearchHandled = true;
      if (resumePicker()) return;
      const query = new URL(location.href).searchParams.get('Ntt')?.trim();
      if (query) {
        runSearchRequest(query, true, true);
        return;
      }
    }
    if (window.scrollY > 100) host.scrollIntoView({block: 'start'});
  }

  function show(view) {
    state.view = view;
    render();
    host.scrollIntoView({block: 'start'});
    inner.querySelector('h1').focus({preventScroll: true});
    if (view === 'cart' && !state.cart.detailQuotes && !state.cart.transfer) verifyLiveCart();
  }

  function rememberPicker() {
    if (!state.query) return;
    const cart = state.cart && {...state.cart, detailQuotes: undefined, detailBusy: false, transferBusy: false,
      transfer: state.cart.transfer ? [...state.cart.transfer] : undefined};
    const picker = {query: state.query, intent: state.intent, gift: state.gift, giftStyle: state.giftStyle,
      giftStyleSelected: state.giftStyleSelected,
      revealedOffers: [...state.revealedOffers], view: state.view, cart,
      criteria: state.criteria, error: state.error, liveItems: state.liveItems, liveMissing: state.liveMissing,
      pending: state.planning || state.liveBusy, offerDrafts: [...state.offerDrafts],
      categoryFilter: state.categoryFilter, brandFilter: state.brandFilter};
    Promise.resolve().then(() => chrome.runtime.sendMessage({type: 'save-picker', picker})).catch(() => {});
  }

  function resumePicker() {
    if (!previousPicker?.query) return false;
    const {pending, offerDrafts, revealedOffers, cart, ...rest} = previousPicker;
    Object.assign(state, rest, {offerDrafts: new Map(offerDrafts), revealedOffers: new Set(revealedOffers),
      cart: cart ? {...cart, transfer: cart.transfer ? new Map(cart.transfer) : undefined} : null});
    if (state.gift && !state.giftStyleSelected) {
      state.giftStyle = giftStyleFromQuery(state.query, state.giftStyle);
      if (state.cart?.criteria.gift && state.cart.giftStyle === rest.giftStyle && !state.cart.giftStyleSelected) {
        state.cart.giftStyle = state.giftStyle;
      }
    }
    if (pending) runSearchRequest(state.query, false, true);
    else {
      render();
      syncNativeResults();
      if (state.view === 'cart' && state.cart && !state.cart.transfer) verifyLiveCart();
    }
    return true;
  }

  function setCriteria(criteria) {
    state.planning = false;
    state.error = '';
    const previousPrice = saved.previousPrice;
    const hasReference = Number.isFinite(previousPrice) && previousPrice > 0;
    state.criteria = {...criteria, pastCreamPrice: hasReference ? previousPrice : null};
    if (criteria.mode === 'repeat' || (criteria.cheaper && !hasReference)) {
      state.request++;
      state.liveBusy = false;
      state.error = criteria.mode === 'repeat'
        ? 'Для точного повтора откройте историю заказов ЛЭТУАЛЬ.'
        : 'Укажите цену предыдущего крема в разделе «Мои предпочтения».';
      renderSelectionResults();
      return;
    }
    if (criteria.literalSearch) {
      state.request++;
      state.liveBusy = false;
      state.liveRetrying = false;
      renderSelectionResults();
    } else collectLiveResults(state.criteria);
  }

  async function collectLiveResults(criteria, retryMissing = false) {
    if (retryMissing && (state.liveRetrying || !state.liveMissing.length)) return;
    const request = ++state.request;
    const searchCategories = retryMissing ? state.liveMissing : criteria.categories;
    const previousItems = retryMissing ? state.liveItems : [];
    state.assembling = false;
    state.liveRetrying = retryMissing;
    if (!searchCategories.length || (state.intent === 'basket' && !criteria.gift && criteria.categories.length > 3)) {
      state.liveBusy = false;
      state.error = 'Для готовой корзины выберите от одной до трёх категорий.';
      renderSelectionResults();
      return;
    }
    if (!retryMissing) {
      state.liveItems = [];
      state.liveMissing = [];
      state.liveBusy = true;
      renderSelectionResults();
    }
    const load = (key, query, timeout = 8500) => queueCatalogJob(() =>
      request === state.request ? loadLiveCategory(key, query, timeout) : []);
    const supplementalHomeRoles = ['roomSpray', 'homeSachet'].filter(key => criteria.giftScent && !criteria.fragrance &&
      !criteria.requiredCategories?.includes(key) && searchCategories.includes(key));
    const result = await Promise.allSettled(searchCategories.map(async key => {
      const options = (criteria.alternativeSearches?.[key] || []).slice(0, state.intent === 'product' ? 3 : 1);
      if (options.length) {
        const searches = [criteria, ...options.map(term => ({...criteria, searchTerms: {...criteria.searchTerms, [key]: term}}))];
        const matched = await Promise.allSettled(searches.map(query => load(key, query, 7500)));
        const available = matched.flatMap(value => value.status === 'fulfilled' ? value.value : []);
        if (available.length) {
          const unique = new Map();
          for (const item of available) if (!unique.has(productIdentity(item))) unique.set(productIdentity(item), item);
          return [...unique.values()].slice(0, 20);
        }
        if (!supplementalHomeRoles.includes(key)) {
          const failed = matched.find(value => value.status === 'rejected');
          if (failed) throw failed.reason;
          return [];
        }
      } else if (!supplementalHomeRoles.includes(key) || criteria.searchTerms?.[key] === liveSearchTerms[key]) {
        return load(key, criteria);
      }
      const primary = options.length ? {status:'fulfilled', value:[]} :
        await load(key, criteria, 6500).then(value => ({status:'fulfilled', value}), reason => ({status:'rejected', reason}));
      if (request !== state.request || primary.value?.length) return primary.value || [];
      const searchTerms = {...criteria.searchTerms, [key]: liveSearchTerms[key]};
      const found = await load(key, {...criteria, searchTerms, contextual: true}, 6500);
      if (!found.length && primary.status === 'rejected') throw primary.reason;
      return found;
    }).map(async (firstPass, index) => {
      const key = searchCategories[index];
      const originalTerm = criteria.searchTerms?.[key] || liveSearchTerms[key];
      const prefix = catalogBackupPrefixes[key];
      const backup = prefix && originalTerm && !originalTerm.toLowerCase().split(/\s+/).includes(prefix) ? prefix + ' ' + originalTerm : '';
      const fallback = criteria.fallbackSearches?.[key] || backup;
      let primaryFailure;
      const found = await firstPass.catch(error => { primaryFailure = error; return []; });
      if (!fallback || fallback === originalTerm) {
        if (primaryFailure) throw primaryFailure;
        return found;
      }
      const maximum = key === 'catalog3' && /^плед/i.test(fallback) ? criteria.budget * 0.8 : criteria.budget;
      if (found.some(item => item.price <= maximum && !reason(item, criteria)) || request !== state.request) return found;
      const searchTerms = {...criteria.searchTerms, [key]: fallback};
      const extra = await load(key, {...criteria, searchTerms}, 6500).catch(error => {
        if (!found.length) throw error;
        return [];
      });
      if (!extra.length && primaryFailure) throw primaryFailure;
      return [...new Map([...found, ...extra].map(item => [productIdentity(item), item])).values()];
    }));
    if (!retryMissing && request === state.request) {
      const failed = result.flatMap((entry, index) => entry.status === 'rejected' ? [index] : []);
      const recovered = await Promise.allSettled(failed.map(index => load(searchCategories[index], criteria, 6500)));
      recovered.forEach((entry, index) => { if (entry.status === 'fulfilled') result[failed[index]] = entry; });
    }
    if (request !== state.request) return;
    let items = result.flatMap(item => item.status === 'fulfilled' ? item.value : []);
    if (criteria.ingredients?.length || criteria.scentTerm || criteria.focusNote) {
      const needsDetails = item => criteria.ingredients?.length ||
        Boolean((criteria.scentTerm || item.category === criteria.focusCategory && criteria.focusNote) && reason(item, criteria));
      const checks = criteria.categories.flatMap(key => items.filter(item =>
        item.category === key && needsDetails(item) && fitsBudget([item], criteria)).slice(0, key === 'perfume' ? 6 : 4));
      const verified = items.filter(item => !needsDetails(item));
      for (let offset = 0; offset < checks.length; offset += 4) {
        const batch = checks.slice(offset, offset + 4);
        const details = await Promise.allSettled(batch.map(item => checkLiveItem(item, criteria.ingredients?.length ? undefined : 5500)));
        if (request !== state.request) return;
        for (const [index, detail] of details.entries()) {
          if (detail.status !== 'fulfilled' || !detail.value.variantMatches) continue;
          const quote = detail.value;
          const item = {...batch[index], ingredients: quote.ingredients, notes: quote.notes, photo: quote.photo || batch[index].photo};
          if (quote.available !== false && !reason(item, criteria)) verified.push(item);
        }
      }
      items = verified;
    }
    if (criteria.exclusionClaims?.length) {
      const verified = item=>criteria.exclusionClaims.every(claim=>hasExclusionClaim(item,claim));
      const leads = items.filter(item=>!verified(item) && fitsBudget([item],criteria)).slice(0,8);
      const descriptions = new Map(await Promise.all(leads.map(async item=>[item.id,
        (await catalogCardFacts(item,{photo:false,description:true},()=>request===state.request))?.description])));
      if (request !== state.request) return;
      items = items.map(item=>descriptions.get(item.id) ? {...item,description:descriptions.get(item.id)} : item)
        .filter(verified);
    }
    const notesToVerify = supplementalHomeRoles.flatMap(key => {
      const affordable = items.filter(item => item.category === key && fitsBudget([item], criteria));
      return affordable.some(item => matchesScent(item, criteria.giftScent)) ? [] : affordable.slice(0, 2);
    });
    if (notesToVerify.length) {
      const details = await Promise.allSettled(notesToVerify.map(item => checkLiveItem(item, 5000)));
      if (request !== state.request) return;
      const notes = new Map(details.flatMap((detail, index) => detail.status === 'fulfilled' &&
        detail.value.variantMatches && detail.value.available !== false && detail.value.notes
        ? [[notesToVerify[index].id, detail.value.notes]] : []));
      items = items.map(item => notes.has(item.id) ? {...item, notes: notes.get(item.id)} : item);
    }
    if (items.length && items.every(item => !item.photo)) {
      state.assembling = true;
      if (!retryMissing) renderSelectionResults();
      const lead = criteria.categories.flatMap(key => items.filter(item => item.category === key).slice(0, 1));
      const photographed = await fillMissingCatalogPhotos(lead, 6);
      if (request !== state.request) return;
      const pictures = new Map(photographed.map(item => [item.id, item.photo]));
      items = items.map(item => ({...item, photo: pictures.get(item.id) || item.photo}));
    }
    state.liveItems = [...previousItems, ...items];
    state.liveMissing = searchCategories.filter((_, index) => result[index].status === 'rejected');
    state.liveBusy = false;
    state.liveRetrying = false;
    state.assembling = false;
    if (state.view === 'selection') renderSelectionResults();
    if (state.intent !== 'product' || !searchTexturePreferences(criteria.originalQuery).length) return;
    const leads = rankCatalogItems(items, criteria.originalQuery, criteria).slice(0, 8);
    const evidence = await Promise.all(leads.map(async item => {
      const quote = await catalogCardFacts(item, {photo: false, description: true}, () => request === state.request);
      return [productIdentity(item), quote?.description];
    }));
    if (request !== state.request || !evidence.some(([, description]) => description)) return;
    const descriptions = new Map(evidence);
    state.liveItems = state.liveItems.map(item => {
      const description = descriptions.get(productIdentity(item));
      return description ? {...item, description} : item;
    });
    if (state.view === 'selection') renderSelectionResults();
  }

  function productName(item) {
    return [item.brand, item.name, item.variant].filter(Boolean).join(' · ');
  }

  function isGiftQuery(text) {
    return /п[оа]дар(?:ок|к[а-я]+|ов|очн[а-я]*)|презент/i.test(text) ||
      /(?:маме|девушке|подруге|коллеге|жене)\s+(?:на\s+)?(?:8\s+марта|юбилей|день рождения|новосель[а-я]*)/i.test(text);
  }

  function singleGiftCategory(text) {
    if (/набор|комплект|корзин|несколько\s+(?:товар|позици|средств)/i.test(text)) return '';
    if (/собери|собрать|составь/i.test(text) && !/(?:^|[^\p{L}])(?:один|одну|одно|только)(?!\p{L})/iu.test(text)) return '';
    const excluded = exclusionPhrases(text).flatMap(categoryExclusions);
    const roles = requiredGiftCategories(text).filter(role => !excluded.includes(role));
    return roles.length === 1 ? roles[0] : '';
  }

  const referenceRequest = /как (?:у меня )?в прошлый раз|как прошл[а-я]* (?:аромат|крем|духи|сыворотк|товар|средство)|как у моего прошлого аромата|как (?:то|тот|та),? что (?:я )?(?:брал|покупал)/i;

  function looksLikeAssistantRequest(text) {
    if (searchTexturePreferences(text).length) return true;
    if (/^(?:пожалуйста[,\s]+)?(?:собери|собрать|составь|подбери|подобрать|помоги|посоветуй|предложи|замени|повтори)(?=\s)/i.test(text)) return true;
    if (isGiftQuery(text) && (giftTone(text) !== 'neutral' || /для|бюджет|до\s*\d|любит|собрать|8\s+марта|юбилей|день рождения/i.test(text))) return true;
    if (referenceRequest.test(text) || /любим[а-я]+ (?:бренд|аромат)|аллерги[яю]|не переношу/i.test(text)) return true;
    return (budgetAmount.test(text.replace(/[\u00a0\u202f]/g, ' ')) || /бюджет|без отдуш|без аромат|легк[а-я]* текстур|лёгк[а-я]* текстур/i.test(text) ||
      roseMention.test(text) || /с нот|с аромат/i.test(text) || liveAttributes.some(attribute => attribute.match.test(text))) &&
      Object.values(patterns).some(pattern => new RegExp(pattern, 'i').test(text));
  }

  function runSearchRequest(text, scroll, useModel = false) {
    const gift = (isGiftQuery(text) || /(?:парню|папе|брату)\s+на\s+(?:день|юбилей|праздник)|что[ -]нибудь\s+под\s+парня/i.test(text)) && !singleGiftCategory(text);
    state.view = 'selection';
    mount();
    host.hidden = false;
    state.gift = gift;
    state.giftStyle = giftStyleFromQuery(text);
    state.giftStyleSelected = false;
    state.revealedOffers.clear();
    const assemble = gift || /собер|собрать|корзин|набор|комплект|составь/i.test(text);
    const action = assemble || /повтори|замени|дешевле прошл/i.test(text) ? 'basket' : 'product';
    switchIntent(action, text, useModel);
    rememberPicker();
    syncNativeResults();
    if (useModel) {
      const input = document.querySelector(searchInputSelector);
      if (input && input.value !== text) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
        input.dispatchEvent(new Event('input', {bubbles: true}));
      }
    }
    section.classList.remove('cart-screen');
    if (scroll) host.scrollIntoView({block: 'start', behavior: 'smooth'});
  }

  function assistantSearchFromForm(event, form) {
    if (event.defaultPrevented || !form) return;
    const input = form.querySelector(nativeSearchField);
    const text = input?.value.trim() || '';
    if (!text || text.length > 350) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, composed: true}));
    input.blur();
    runSearchRequest(text, true, true);
    const title = inner.querySelector('h1');
    title.focus({preventScroll: true});
    // Close the site's suggestions through its own outside-click behavior.
    title.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true}));
    title.dispatchEvent(new MouseEvent('click', {bubbles: true, composed: true}));
  }

  window.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.repeat || !event.target.matches?.(searchInputSelector)) return;
    assistantSearchFromForm(event, event.target.form);
  }, true);
  window.addEventListener('click', event => {
    const submit = event.target.closest?.('form#search-form button[type="submit"]');
    if (submit && !submit.disabled && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      assistantSearchFromForm(event, submit.form);
    }
  }, true);
  window.addEventListener('submit', event => {
    if (event.target.matches?.('form#search-form')) assistantSearchFromForm(event, event.target);
  }, true);

  function readGiftQuery(text) {
    const base = readQuery('Собери уход. ' + text);
    if (base.error) return base;
    const rose = roseMention.test(text);
    const male = maleAudience(text) && !rose;
    const context = giftContexts.find(entry => entry.matches.test(text));
    const recipes = contextRecipes(context, text) || (rose ? [...giftSets, ...homeGiftRecipes.slice(0, 2), generalGiftSets[0]] : /брить|дезодорант|гель\s+для\s+душа/i.test(text)
      ? mensGiftSets : generalGiftSets);
    const roles = recipeRoles(recipes);
    const note = !rose && Object.entries(scentPatterns).find(([, pattern]) => pattern.test(text))?.[0];
    const searchTerms = context?.searchTerms || (male && !context ? mensGiftSearch : undefined);
    const recipient = /(?:для\s+мамы|маме|мама)(?=[\s,.;!?]|$)/i.test(text) ? 'для мамы' : '';
    return {...base, mode: 'routine', gift: true, rose, male, recipient, cheaper: false,
      categories: roles, categoryNames: {...categories, ...giftCategoryNames, ...context?.searchTerms}, searchTerms, contextual: Boolean(context),
      giftSets: recipes, catalogQuery: context?.catalogQuery || (male ? 'мужской уход' : note || ''),
      budgetAssumed: !budgetAmount.test(text.replace(/[\u00a0\u202f]/g, ' '))};
  }

  function readProductQuery(text) {
    const normalized = text.toLowerCase().replace(/ё/g, 'е');
    const oneGiftRole = isGiftQuery(text) ? singleGiftCategory(text) : '';
    const matched = oneGiftRole ? [oneGiftRole] : Object.entries(patterns).filter(([, pattern]) => new RegExp(pattern, 'i').test(normalized)).map(([key]) => key);
    const criteria = readQuery('Собери набор. ' + text);
    if (criteria.error) return criteria;
    const male = maleAudience(text);
    if (!matched.length) {
      const term = localProductTerm(text.replace(/[\u00a0\u202f]/g, ' '));
      return term ? {...criteria, mode: 'routine', categories: ['catalog1'], searchTerms: {catalog1:term},
        catalogQuery:term, categoryNames:{catalog1:term}} : {error: 'Укажите название или вид товара.'};
    }
    const roles = oneGiftRole ? [oneGiftRole] : matched.length ? matched.filter(key => criteria.categories.includes(key))
      : male ? Object.keys(mensGiftSearch) : Object.keys(categories);
    if (oneGiftRole) {
      const note = giftNote(text);
      const term = ((male && mensGiftSearch[oneGiftRole]) || liveSearchTerms[oneGiftRole]).replace(/ роза$/, '');
      return {...criteria, mode: 'routine', male, categories: roles, categoryNames: {...categories, ...giftCategoryNames},
        searchTerms: {[oneGiftRole]: [term, note].filter(Boolean).join(' ')},
        focusCategory: note ? oneGiftRole : '', focusNote: note || ''};
    }
    return {...criteria, mode: 'routine',
      male, categories: roles, searchTerms: male ? mensGiftSearch : undefined,
      categoryNames: male ? {...categories, ...giftCategories} : undefined,
      attributes: matched.length === 1 ? liveAttributes.filter(attribute => attribute.match.test(normalized)) : []};
  }

  async function parseQuery(text, useModel = false) {
    state.productMessage = '';
    state.offerDrafts.clear();
    state.categoryFilter = '';
    state.brandFilter = '';
    state.planning = false;
    const sensitive = /аллерг|неперенос|не перенос/i.test(text);
    const ingredientText = text.match(/(?:аллерг[а-я]*\s+на|не переношу|исключи ингредиент)\s+([^.;!?]+)/i)?.[1] || '';
    const explicitIngredients = ingredientTerms(ingredientText);
    const fromReference = !state.gift && referenceRequest.test(text);
    const gift = state.gift;
    const catalogText = ingredientText ? text.slice(0, text.indexOf(ingredientText)).replace(/(?:аллерг[а-я]*\s+на|не переношу|исключи ингредиент)\s*$/i, '').trim() : text;
    const exclusions = exclusionPhrases(catalogText);
    const exclusionClaims = catalogueExclusionClaims.filter(rule=>rule.query.test(catalogText)).map(rule=>rule.label);
    const noteExclusion = /^(?:отдуш|ароматизатор|запах|parfum|fragrance)/i;
    const unknownExclusion = exclusions.some(phrase => !noteExclusion.test(phrase) && !searchFinishPreference.test(phrase) &&
      !categoryExclusions(phrase).length && !(gift && Object.values(scentPatterns).some(pattern => pattern.test(phrase))));
    const writtenBudget = budgetAmount.test(text.replace(/[\u00a0\u202f]/g, ' '));
    if (state.intent === 'product' && !sensitive && !fromReference && !looksLikeAssistantRequest(text) &&
        !writtenBudget && !unknownExclusion && !/^(?:хочу|ищу|нуж(?:ен|на|но|ны))\s|не дороже|без\s|от\s+\d+\s*(?:₽|руб)|\b(?:looking for|find me|without|under)\b/i.test(text)) {
      const term = text.match(/^артикул\s*[:№#]?\s*(\w{5,20})$/i)?.[1] || text;
      setCriteria({...initial, mode: 'routine', categories: [], literalSearch: true, originalQuery: term,
        catalogQuery: term, budgetAssumed: true});
      return;
    }
    let next = sensitive && !explicitIngredients.length
      ? {error: 'Укажите ингредиент точно. Для подбора проверяем составы, опубликованные в карточках.'}
      : state.intent !== 'product' && !gift && unknownExclusion ? {error: 'Это исключение пока нельзя проверить по карточкам. Можно указать «без отдушки» или исключить категорию, например «без сыворотки».'}
      : gift ? readGiftQuery(catalogText)
      : state.intent === 'product' ? readProductQuery(catalogText) : readQuery(catalogText);

    if (fromReference) {
      const reference = saved.reference;
      const scent = reference?.scent || saved.favoriteScent;
      const specificallyScent = /аромат|отдушк|пахнущ/i.test(text);
      const direction = /не дороже/i.test(text) ? 'at-most' : /подороже|дороже/i.test(text) ? 'more'
        : /подешевле|дешевле/i.test(text) ? 'less' : '';
      const referencePrice = reference?.price || (reference?.category === 'cream' ? saved.previousPrice : null);
      if (reference && direction && !referencePrice) {
        next = {error: 'Сохраните товар из подборки после сверки цены. Тогда сможем подобрать дешевле или дороже.'};
      } else if (reference && (!specificallyScent || scent) && Object.hasOwn(liveSearchTerms, reference.category)) {
        const base = readQuery('Собери набор. ' + catalogText);
        if (!base.error) {
          state.intent = 'product';
          const firstNote = specificallyScent || reference.category === 'perfume' ? scent?.split(',')[0].trim() || '' : '';
          const term = liveSearchTerms[reference.category].replace(/ роза$/, '');
          next = {...base, mode: 'routine', cheaper: false, categories: [reference.category], scentTerm: firstNote,
            categoryNames: {...categories, ...giftCategories},
            searchTerms: {[reference.category]: [term, firstNote].filter(Boolean).join(' ')},
            reference: reference.title, referenceVolume: reference.variant, referencePrice, referencePriceDirection: direction};
          resultsHeading.textContent = 'Подходящие товары';
        }
      } else next = {error: 'Запомните товар в подборке. Если на карточке нет нот, укажите любимый аромат в «Моих предпочтениях».'};
    }

    const localRestrictions = /уже есть|убери|не добавляй|исключи/i.test(text);
    if (useModel && !fromReference && !sensitive && !explicitIngredients.length &&
        (state.intent === 'product' || gift || !unknownExclusion) && text.length <= 350 &&
        !/повтор|снова заказать|тот же|прошл/i.test(text) && (gift || !localRestrictions) &&
        !/\b\d{2}[ -]?\d{2}[ -]?\d{3,}\b|@/.test(text)) {
      const base = readQuery('Собери набор. ' + text);
      if (!base.error) {
        const request = ++state.request;
        state.planning = true;
        renderSelectionResults();
        const plan = await Promise.resolve().then(() => chrome.runtime.sendMessage({type: 'catalog-search-plan', query: text,
          intent: gift ? 'gift' : state.intent})).catch(() => null);
        if (request !== state.request) return;
        state.planning = false;
        const keys = Object.keys(plan?.queries || {});
        const oneGiftRole = isGiftQuery(text) ? singleGiftCategory(text) : '';
        const actualGift = !oneGiftRole && (plan?.intent === 'gift' || gift && plan?.intent !== 'product');
        if (keys.length && keys.every(key => Object.hasOwn(liveSearchTerms, key)) && (!actualGift || plan.sets?.length) &&
            (!oneGiftRole || keys.includes(oneGiftRole))) {
          state.gift = actualGift;
          if (actualGift && !state.giftStyleSelected) state.giftStyle = giftStyleFromQuery(text, plan.giftStyle);
          state.intent = !oneGiftRole && (actualGift || plan.intent === 'basket') ? 'basket' : 'product';
          const previous = next.error || gift !== actualGift ? base : next;
          const rose = actualGift && roseMention.test(text);
          const male = maleAudience(text) && !rose;
          const explicit = oneGiftRole ? [oneGiftRole] : !actualGift && state.intent === 'product' && /парфюм|духи|туалетн[а-я]*\s+вод/i.test(text)
            ? keys.filter(key => key === 'perfume') : keys;
          const terms = {...plan.queries};
          if (male && terms.perfume && !/муж|\bmen\b/i.test(terms.perfume)) terms.perfume += ' мужские';
          if (male && terms.roseShower && !/муж|\bmen\b/i.test(terms.roseShower)) terms.roseShower += ' мужской';
          const roleNames = Object.fromEntries(keys.filter(key => /^catalog[1-6]$/.test(key)).map(key => [key, plan.queries[key]]));
          next = {...previous, mode: 'routine', gift: actualGift, rose, male,
            categories: explicit.length ? explicit : keys,
            categoryNames: {...categories, ...giftCategoryNames, ...roleNames}, searchTerms: terms, alternativeSearches: plan.alternatives,
            giftSets: plan.sets, ai: true,
            catalogQuery: oneGiftRole ? terms[oneGiftRole] : plan.catalogQuery,
            budget: !writtenBudget && plan.budget ? plan.budget : previous.budget,
            budgetAssumed: !writtenBudget && !plan.budget};
          renderSelection();
        }
      }
    }
    if (next.error) {
      state.request++;
      state.liveBusy = false;
      state.error = next.error;
      renderSelectionResults();
      return;
    }
    if (!next.gift) {
      const hasBudget = writtenBudget || next.ai && next.budgetAssumed === false;
      const ownBudget = validBudget(saved.budget);
      const excludedCategories = [...new Set(exclusions.flatMap(categoryExclusions))];
      const avoidedNotes = Object.entries(scentPatterns).filter(([, pattern]) =>
        exclusions.some(phrase=>!noteExclusion.test(phrase) && pattern.test(phrase))).map(([note])=>note);
      next = {...next,
        categories: next.categories.filter(key => !excludedCategories.includes(key)), excludedCategories, avoidedNotes,
        exclusionClaims,
        budget: !hasBudget && ownBudget ? saved.budget : next.budget,
        budgetAssumed: !hasBudget && !ownBudget,
        receiving: /доставк|самовывоз|заберу/i.test(text) || !Object.hasOwn(receiving, saved.receiving)
          ? next.receiving : saved.receiving,
        fragrance: next.fragrance || saved.fragrance === true,
        light: next.light || saved.light === true,
        favoriteBrand: saved.favoriteBrand || '',
        priority: requestedPriority(text),
        ingredients: [...new Set([...(Array.isArray(saved.ingredients) ? saved.ingredients : []), ...explicitIngredients])]
      };
      if (!next.reference && saved.favoriteScent && /любим[а-я]+ аромат/i.test(text)) {
        next.searchTerms = Object.fromEntries(next.categories.map(key => [key,
          liveSearchTerms[key].replace(/ роза$/, '') + ' ' + saved.favoriteScent]));
        next.categoryNames = {...categories, ...giftCategories};
      }
      if (saved.favoriteBrand && /любим[а-я]+ бренд/i.test(text)) {
        next.searchTerms = Object.fromEntries(next.categories.map(key => [key,
          liveSearchTerms[key].replace(/ роза$/, '') + ' ' + saved.favoriteBrand]));
        next.categoryNames = {...categories, ...giftCategories};
      }
    } else {
      if (explicitIngredients.length) next.ingredients = explicitIngredients;
      next = giftCriteria(next, text);
      next.exclusionClaims = exclusionClaims;
      if (next.requiredCategories.length > 4) {
        state.request++;
        state.liveBusy = false;
        state.error = 'Для готового набора укажи до четырёх обязательных категорий. Остальные товары можно добавить после выбора.';
        renderSelectionResults();
        return;
      }
    }
    setCriteria({...next, originalQuery: text});
  }

  const chips = element('div', undefined, 'chips');
  const giftSelectionSummary = element('div', undefined, 'gift-selection-stats');
  const selectionResults = element('div', undefined, 'selection-results');
  const resultsHeading = element('h2');
  const preferences = element('details', undefined, 'preferences');
  /*__CATALOG_VIEW__*/

  function switchIntent(intent, text, useModel = false) {
    state.intent = intent;
    state.error = '';
    state.productMessage = '';
    state.query = text;
    state.liveItems = [];
    state.liveMissing = [];
    state.liveBusy = true;
    renderSelection();
    parseQuery(text, useModel);
  }

  function renderPreferences() {
    const criteria = state.criteria;
    const budget = element('input');
    budget.type = 'number';
    budget.min = '1';
    budget.max = String(maxBudget);
    budget.value = criteria.literalSearch && criteria.budgetAssumed ? '' : criteria.budget;
    budget.addEventListener('input', () => budget.setCustomValidity(''));
    const receipt = select(Object.entries(receiving), criteria.receiving);
    const fragrance = choice('Без отдушки', criteria.fragrance);
    const cheaper = choice('Крем дешевле прошлого', criteria.cheaper);
    const light = choice('Лёгкая текстура', criteria.light);
    const fields = element('div', undefined, 'preference-fields');
    fields.append(label(criteria.gift ? 'Лимит на товары, ₽' : 'Бюджет, ₽', budget));
    if (!criteria.gift) fields.append(label('Получение', receipt));

    const group = element('fieldset');
    group.append(element('legend', 'Что добавить'));
    const names = criteria.searchTerms ? criteria.categoryNames : criteria.gift ? giftCategories : categories;
    const categoryControls = Object.entries(names).filter(([key]) => !criteria.searchTerms || criteria.categories.includes(key))
      .map(([key, title]) => [key, choice(title, criteria.categories.includes(key))]);
    for (const [, control] of categoryControls) group.append(control.wrapper);
    group.hidden = criteria.mode !== 'routine' || criteria.gift || criteria.literalSearch;

    const flags = element('div', undefined, 'preference-flags');
    if (!criteria.gift && !criteria.literalSearch) flags.append(fragrance.wrapper, cheaper.wrapper, light.wrapper);
    const actions = element('div', undefined, 'actions');
    actions.append(button('Применить', () => {
      const amount = budget.valueAsNumber;
      if (!validBudget(amount)) {
        budget.setCustomValidity(budgetErrorMessage);
        budget.reportValidity();
        return;
      }
      const next = {
        ...criteria, budget: amount, receiving: receipt.value,
        categories: criteria.gift || criteria.literalSearch ? criteria.categories
          : criteria.mode === 'routine' ? categoryControls.filter(([, control]) => control.input.checked).map(([key]) => key) : ['cream'],
        fragrance: fragrance.input.checked, cheaper: cheaper.input.checked, light: light.input.checked,
        budgetAssumed: false
      };
      const categoryText = next.categories.map(key => categoryName(key).toLowerCase()).join(', ');
      const task = state.intent === 'product' ? 'Подбери: ' + categoryText :
        next.mode === 'routine' ? 'Собери набор: ' + categoryText :
        next.mode === 'replace' ? 'Замени прошлый крем' : 'Повтори прошлый крем';
      if (!next.gift && !next.literalSearch) {
        state.query = task + ' до ' + cash(next.budget) +
          (next.receiving === 'pickup' ? ' с самовывозом' : ' с доставкой') +
          (next.fragrance ? ', без отдушки' : '') + (next.cheaper ? ', дешевле прошлого' : '') +
          (next.light ? ', лёгкая текстура' : '') + '.';
      }
      preferences.open = false;
      state.productMessage = '';
      if (criteria.gift) {
        const gift = giftCriteria(next, state.query);
        setCriteria({...gift, priority: criteria.priority || gift.priority});
      } else {
        setCriteria(next);
      }
    }, 'primary'));
    preferences.replaceChildren(element('summary', criteria.gift ? 'Параметры набора' : 'Настроить подбор'), fields, group, flags, actions);
  }

  function priorityControl(criteria) {
    const toolbar = element('div', undefined, 'priority-control');
    const active = criteria.priority || 'match';
    const available = Object.entries(priorities).filter(([key]) => key !== 'full' || criteria.gift);
    const control = select(available, active);
    control.className = 'priority-sort';
    control.setAttribute('aria-label', 'Сортировка');
    const dropdown = element('span', undefined, 'catalog-filter');
    dropdown.append(control);
    const caption = element('label', undefined, 'priority-label');
    caption.append(element('span', 'Сортировка'), dropdown);
    toolbar.append(caption);
    control.addEventListener('change', () => {
      state.criteria = {...state.criteria, priority: control.value};
      renderSelectionResults();
      selectionResults.querySelector('.priority-sort')?.focus({preventScroll: true});
    });
    if (active === 'rating' && !state.liveItems.some(ratingValue)) {
      toolbar.append(element('p', 'В найденных карточках оценок нет. Порядок по запросу сохранён.', 'priority-hint'));
    }
    return toolbar;
  }

  function giftReveal(card, key, offer, index) {
    if (state.revealedOffers.has(key)) {
      renderGiftRatings(card, offer.items);
      return card;
    }
    const region = element('div', undefined, 'gift-offer-shell');
    const wrapping = element('span', undefined, 'gift-reveal-wrapping');
    wrapping.setAttribute('aria-hidden', 'true');
    for (const side of ['top', 'right', 'bottom', 'left']) {
      wrapping.append(element('span', undefined, 'gift-reveal-flap flap-' + side));
    }
    const scene = element('span', undefined, 'gift-reveal-scene');
    scene.setAttribute('aria-hidden', 'true');
    scene.append(element('span', undefined, 'gift-reveal-light'));
    scene.append(element('span', undefined, 'gift-reveal-photo'));
    const sparks = element('span', undefined, 'gift-reveal-sparks');
    for (let index = 0; index < 7; index++) sparks.append(element('i'));
    scene.append(sparks);
    const caption = element('span', undefined, 'gift-reveal-caption');
    caption.append(element('strong', offer.title), element('span', 'Открыть бокс', 'gift-reveal-cta'));
    const trigger = button(undefined, () => {
      if (state.revealedOffers.has(key)) return;
      state.revealedOffers.add(key);
      rememberPicker();
      const keyboardFocus = trigger.matches(':focus-visible');
      const finish = () => {
        trigger.remove();
        card.inert = false;
        renderGiftRatings(card, offer.items);
        if (!region.closest('.offers')?.querySelector('.gift-reveal-button:not(:disabled)')) {
          selectionResults.querySelector('.gift-reveal-all')?.remove();
        }
        if (keyboardFocus) card.querySelector('h3')?.focus({preventScroll: true});
      };
      trigger.setAttribute('aria-expanded', 'true');
      trigger.disabled = true;
      card.classList.remove('gift-offer-covered');
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finish();
        return;
      }
      region.classList.add('gift-reveal-open');
      trigger.addEventListener('animationend', event => {
        if (event.target === trigger && event.animationName === 'box-cover-out') finish();
      });
    }, 'gift-reveal-button');
    trigger.append(wrapping, scene, caption, element('span', cash(total(offer.items)), 'gift-cover-price'));
    trigger.setAttribute('aria-label', 'Открыть бокс: ' + offer.title);
    trigger.setAttribute('aria-expanded', 'false');
    card.id = 'gift-offer-' + index;
    trigger.setAttribute('aria-controls', card.id);
    setGiftRevealArt(trigger, state.giftStyle);
    card.inert = true;
    card.classList.add('gift-offer-covered');
    card.querySelector('h3').tabIndex = -1;
    region.append(trigger, card);
    return region;
  }

  const giftRatingReads = new Map();

  function giftProductTile(item, replace) {
    const tile = element('li', undefined, 'gift-product-tile');
    const media = element('div', undefined, 'gift-product-media');
    const photo = image(item, 'set-photo');
    if (photo) {
      const photoLink = shopLink(item.category, item);
      photoLink.className = 'set-photo-link';
      photoLink.setAttribute('aria-label', item.name);
      photoLink.replaceChildren(photo);
      media.append(photoLink);
    } else media.append(element('span', categoryName(item.category), 'gift-product-no-photo'));
    const rating = element('span', undefined, 'gift-product-rating');
    paintGiftRating(rating, item);
    media.append(rating, element('strong', cash(item.price), 'gift-product-price'));

    const link = shopLink(item.category, item);
    link.className = 'offer-product-link';
    link.textContent = item.name;
    link.title = item.name;
    const copy = element('div', undefined, 'gift-product-copy');
    copy.append(element('span', categoryName(item.category), 'set-role'));
    const label = [item.brand, productSize(item)].filter(Boolean).join(' · ');
    if (label) copy.append(element('span', label, 'gift-product-brand'));
    copy.append(link);
    const actions = element('div', undefined, 'gift-product-actions');
    if (item.href) {
      const reviews = shopLink(item.category, item);
      const url = new URL(reviews.href);
      url.hash = 'reviews';
      reviews.href = url.href;
      reviews.textContent = 'Отзывы';
      reviews.className = 'product-review-link';
      reviews.setAttribute('aria-label', 'Отзывы о товаре «' + item.name + '»');
      actions.append(reviews);
    }
    const change = button('Заменить', replace, 'text-button inline-replace');
    change.setAttribute('aria-label', 'Заменить ' + item.name + ' в списке');
    actions.append(change);
    tile.append(media, copy, actions);
    return tile;
  }

  function paintGiftRating(badge, item) {
    const rating = ratingValue(item);
    badge.hidden = !rating;
    badge.textContent = rating ? '★ ' + rating.toLocaleString('ru-RU', {minimumFractionDigits: 1}) : '';
    if (rating) {
      badge.dataset.ratingTone = rating >= 4.5 ? 'high' : rating >= 4 ? 'medium' : 'low';
      badge.setAttribute('aria-label', `Средняя оценка ${rating} из 5`);
    }
  }

  function renderGiftRatings(card, items) {
    const badges = card.querySelectorAll('.gift-product-rating');
    items.forEach((item, index) => {
      if (!item.href || ratingValue(item) || item.ratingCount === 0) return;
      if (!giftRatingReads.has(item.href)) {
        const current = state.request;
        const pending = queueCatalogJob(() => current === state.request ? readPublicPage(new URL(item.href), 'Рейтинг ЛЭТУАЛЬ', doc => {
          const rating = readProductRatings(doc);
          return rating.rating ? rating : null;
        }, 5500) : null).catch(() => null);
        giftRatingReads.set(item.href, pending);
        pending.then(quote => { if (!quote?.rating) giftRatingReads.delete(item.href); });
      }
      giftRatingReads.get(item.href).then(quote => {
        if (quote?.rating && badges[index]?.isConnected) paintGiftRating(badges[index], quote);
      });
    });
  }

  function renderSelectionResults() {
    if (!state.planning && !state.liveBusy) rememberPicker();
    const criteria = state.criteria;
    const invalidBudget = state.error === budgetErrorMessage;
    const waitingForCriteria = (state.planning || state.liveBusy) && criteria.originalQuery !== state.query;
    chips.hidden = invalidBudget || waitingForCriteria;
    preferences.hidden = invalidBudget || waitingForCriteria;
    giftSelectionSummary.replaceChildren();
    chips.replaceChildren(
      ...(criteria.literalSearch && criteria.budgetAssumed ? [] :
        [element('span', (criteria.budgetAssumed ? 'Лимит по умолчанию: ' : criteria.budgetTarget ? 'Ориентир ' : 'До ') + cash(criteria.budget), 'chip')]),
      ...(!criteria.literalSearch && (!criteria.gift || /доставк|самовывоз|заберу/i.test(state.query)) ?
        [element('span', receiving[criteria.receiving], 'chip')] : [])
    );
    if (criteria.gift && criteria.giftScent && !criteria.rose) chips.append(element('span', 'Аромат · ' + criteria.giftScent, 'chip'));
    if (criteria.mode === 'routine' && !criteria.categories.includes('cleanser') && /(?:умывалк|очищени|пенк).*(?:уже )?есть/i.test(state.query)) {
      chips.append(element('span', 'Умывалка уже есть', 'chip'));
    }
    if (criteria.fragrance) chips.append(element('span', 'Без отдушки', 'chip'));
    if (criteria.cheaper) chips.append(element('span', 'Дешевле прошлого', 'chip'));
    if (criteria.light) chips.append(element('span', 'Лёгкая текстура', 'chip'));
    if (criteria.rose) chips.append(element('span', 'Роза в названии товара', 'chip'));
    if (criteria.reference) chips.append(element('span', 'По сохранённому товару', 'chip'));
    if (criteria.ingredients?.length) chips.append(element('span', 'Проверяем состав', 'chip'));
    for (const attribute of criteria.attributes || []) chips.append(element('span', attribute.name, 'chip'));
    if (state.intent === 'product' && criteria.categories.length < Object.keys(categories).length) {
      for (const key of criteria.categories) chips.append(element('span', categoryName(key), 'chip'));
    }
    if (state.query && !state.error) renderPreferences();

    selectionResults.replaceChildren();
    if (state.planning || state.liveBusy && !state.error) {
      renderLoading(state.planning ? 0 : state.assembling ? 2 : 1);
      return;
    }
    if (!state.query) {
      renderStart();
      return;
    }
    if (invalidBudget) {
      const form = element('form', undefined, 'alert budget-correction');
      const message = element('p', budgetErrorMessage);
      message.setAttribute('role', 'status');
      const amount = element('input');
      amount.type = 'text';
      amount.inputMode = 'decimal';
      amount.placeholder = '5 000';
      amount.required = true;
      amount.addEventListener('input', () => amount.setCustomValidity(''));
      const submit = element('button', 'Повторить поиск', 'primary');
      form.append(message, label('Бюджет, ₽', amount), submit);
      form.addEventListener('submit', event => {
        event.preventDefault();
        const rubles = parseBudgetRubles(amount.value);
        if (!validBudget(rubles)) {
          amount.setCustomValidity(budgetErrorMessage);
          amount.reportValidity();
          return;
        }
        const replacement = (budgetTargetPhrase.test(state.query) ? 'примерно на ' : 'до ') + cash(rubles);
        const query = budgetAmount.test(state.query) ? state.query.replace(budgetAmount, replacement) : state.query + ' ' + replacement;
        runSearchRequest(query, false, true);
      });
      selectionResults.append(form);
      return;
    }
    if (!state.error && state.liveItems.length) {
      if (state.intent !== 'product') selectionResults.append(priorityControl(criteria));
      if (criteria.gift) {
        selectionResults.append(renderGiftStyles(state.giftStyle, style => {
          state.giftStyle = style;
          state.giftStyleSelected = true;
          for (const cover of selectionResults.querySelectorAll('.gift-reveal-button')) setGiftRevealArt(cover, style);
          rememberPicker();
        }));
      }
    }
    const proposal = state.error ? {error: state.error} : state.intent === 'product' ? null
      : criteria.gift ? selectGiftSets(criteria, state.liveItems) : calculate(criteria, state.liveItems);
    if (!state.error) {
      if (criteria.ingredients?.length && !state.liveItems.length) {
        selectionResults.append(element('p', 'Среди проверенных карточек нет товаров, которые можно показать по заданным исключениям. Проверьте состав на упаковке перед покупкой.', 'alert'));
        return;
      }
      if (state.liveMissing.length && (!criteria.gift || proposal?.options?.length !== 4)) {
        const warning = element('div', undefined, 'alert live-missing');
        const missing = state.liveMissing.map(categoryName).join(', ');
        warning.append(element('p', 'Не загрузились результаты по категориям: ' + missing + '.'));
        const retry = button(state.liveRetrying ? 'Загружаем…' : 'Повторить', () => {
          retry.disabled = true;
          retry.textContent = 'Загружаем…';
          collectLiveResults(state.criteria, true);
        });
        retry.disabled = state.liveRetrying;
        warning.append(retry);
        selectionResults.append(warning);
        if ((!criteria.gift && state.intent === 'basket') || !state.liveItems.length) {
          renderUnifiedCatalog(criteria);
          return;
        }
      }
    }
    if (!state.error && state.intent === 'product') {
      renderUnifiedCatalog(criteria);
      return;
    }
    if (proposal.error) {
      const error = element('p', proposal.error + (criteria.fragrance && !state.error
        ? ' В режиме «без отдушки» подходят только карточки с явной отметкой в выдаче.' : ''), 'alert');
      error.setAttribute('role', 'status');
      selectionResults.append(error);
      if (!state.error) renderUnifiedCatalog(criteria);
      return;
    }

    if (criteria.gift && proposal.options.length) {
      const prices = proposal.options.map(offer => total(offer.items));
      const lowest = Math.min(...prices);
      const highest = Math.max(...prices);
      const label = countLabel(prices.length, {one:'вариант', few:'варианта', many:'вариантов', other:'вариантов'});
      giftSelectionSummary.append(element('strong', label),
        element('span', lowest === highest ? cash(lowest) : `${lowest.toLocaleString('ru-RU')}–${cash(highest)}`));
    }

    const cards = element('div', undefined, 'offers');
    for (const initialOffer of proposal.options) {
      const offerKey = initialOffer.title + ':' + initialOffer.items.map(item => item.id).join(',');
      const edited = state.offerDrafts.get(offerKey);
      const offer = edited && fitsBudget(edited, criteria) && edited.every(item => !reason(item, criteria))
        ? {...initialOffer, items: edited} : initialOffer;
      const card = element('article', undefined, criteria.gift ? 'offer gift-offer' : 'offer');
      const editor = element('div', undefined, 'offer-editor');
      editor.hidden = true;
      const sum = element('p', undefined, criteria.gift ? 'offer-sum gift-price' : 'offer-sum');
      sum.append(element('strong', cash(total(offer.items))), element('span', 'за товары'));
      if (criteria.gift) {
        const stage = element('div', undefined, 'gift-stage');
        stage.append(element('h3', offer.title), sum);
        if (offer.note) stage.append(element('p', offer.note, 'set-note'));
        card.append(stage);
      } else {
        const featured = offer.items.find(item => item.category === 'cream') || offer.items[0];
        const thumbnail = image(featured, 'offer-photo');
        if (thumbnail) card.append(thumbnail);
        card.append(element('h3', offer.title));
      }
      if (!criteria.gift && offer.note) card.append(element('p', offer.note, 'set-note'));
      const contents = element('ul', undefined, 'offer-items' + (criteria.gift ? ' gift-product-grid' : ''));
      for (const item of offer.items) {
        const replace = () => editOffer(offer, offerKey, item, editor);
        if (criteria.gift) {
          contents.append(giftProductTile(item, replace));
          continue;
        }
        const line = element('li');
        const text = element('span', undefined, 'offer-item-copy');
        const link = shopLink(item.category, item);
        link.className = 'offer-product-link';
        link.textContent = productName(item);
        text.append(link);
        const replacement = button('Заменить', replace, 'text-button inline-replace');
        replacement.setAttribute('aria-label', 'Заменить ' + item.name + ' в списке');
        text.append(replacement);
        line.append(text, element('strong', cash(item.price)));
        contents.append(line);
      }
      card.append(contents);
      if (!criteria.gift) card.append(sum);
      if (offer.items.length < 6) card.append(button('Добавить товар', () => editOffer(offer, offerKey, null, editor), 'outline offer-add'));
      card.append(editor);
      card.append(button(criteria.gift ? 'Выбрать набор' : 'Выбрать этот вариант', () => chooseOffer(offer.items, offer.title),
        criteria.gift ? 'primary offer-cta set-cta' : 'outline offer-cta'));
      cards.append(criteria.gift ? giftReveal(card, offerKey, offer, cards.childElementCount) : card);
    }

    if (criteria.gift && criteria.priority === 'budget' && total(proposal.options[0].items) < criteria.budget * 0.65) {
      selectionResults.append(element('p', 'Из подходящих товаров ближе всего к лимиту набор за ' +
        cash(total(proposal.options[0].items)) + '. Можно добавить товар или изменить запрос.', 'priority-hint'));
    }
    if (cards.querySelectorAll('.gift-reveal-button').length > 1) {
      const expandAll = button('Открыть все наборы', () => {
        const covers = cards.querySelectorAll('.gift-reveal-button:not(:disabled)');
        for (const cover of covers) cover.click();
        expandAll.remove();
        resultsHeading.tabIndex = -1;
        resultsHeading.focus({preventScroll:true});
      }, 'text-button gift-reveal-all');
      selectionResults.append(expandAll);
    }
    selectionResults.append(cards);
    renderUnifiedCatalog(criteria);

    const excluded = proposal.pools.flat().map(item => [item, reason(item, criteria)]).filter(([, why]) => why);
    if (excluded.length) {
      const details = element('details', undefined, 'why');
      const list = element('ul');
      for (const [item, why] of excluded.slice(0, 16)) list.append(element('li', productName(item) + ' — ' + why));
      details.append(element('summary', 'Почему другие товары не вошли'), list);
      selectionResults.append(details);
    }
  }

  function heading(text) {
    const title = element('h1', text);
    title.tabIndex = -1;
    return title;
  }

  function editSearchTerms(text, replaced, note) {
    const requested = Object.entries(giftPatterns).filter(([, pattern]) => new RegExp(pattern, 'i').test(text)).map(([key]) => key);
    const roles = requested.length ? requested
      : Object.entries(patterns).filter(([, pattern]) => new RegExp(pattern, 'i').test(text)).map(([key]) => key);
    const creamRoles = ['cream', 'roseHand', 'roseBody'];
    const categories = roles.length === 1 && roles[0] === 'cream' && !/для\s+лица/i.test(text)
      ? (creamRoles.includes(replaced?.category) ? [replaced.category] : creamRoles)
      : roles.length ? roles : replaced ? [replaced.category] : [];
    if (!note) return {};
    return Object.fromEntries(categories.slice(0, 3).map(category => [category,
      (shopTerms[category] || liveSearchTerms[category]).replace(/ роза$/, '').toLowerCase() + ' ' + note]));
  }

  function editOffer(offer, key, replaced, editor) {
    const criteria = state.criteria;
    const opener = root.activeElement;
    const heading = element('h4', replaced ? 'Заменить товар' : 'Добавить товар в набор');
    const status = element('p', undefined, 'live-status edit-status');
    status.setAttribute('role', 'status');
    const progress = element('div', undefined, 'loading-rail edit-progress');
    progress.setAttribute('aria-hidden', 'true');
    progress.append(element('span'));
    progress.hidden = true;
    const results = element('div', undefined, 'edit-options');
    let request = 0;
    const close = button('×', () => {
      request++;
      editor.hidden = true;
      opener?.focus();
    }, 'offer-editor-close');
    close.setAttribute('aria-label', 'Закрыть редактор');
    const title = element('div', undefined, 'offer-editor-heading');
    title.append(heading, close);
    const {container, input} = inputLine('', replaced ? 'Например, дешевле и с розой' : 'Например, крем для рук с розой',
      replaced ? 'Пожелание к замене' : 'Какой товар добавить', async raw => {
        const text = raw.trim();
        const run = ++request;
        progress.hidden = true;
        results.replaceChildren();
        if (!text && !replaced) {
          status.textContent = 'Напишите, какой товар нужен.';
          input.focus();
          return;
        }
        if (/аллерг|неперенос|не перенос/i.test(text)) {
          status.textContent = 'Исключения по составу задаются в исходном запросе или в «Моих предпочтениях».';
          return;
        }
        const used = new Set(offer.items.map(productIdentity));
        const room = criteria.budget - total(offer.items) + (replaced?.price || 0);
        if (room < 1) {
          status.textContent = 'Свободного бюджета для ещё одного товара нет.';
          return;
        }
        const comparison = text.match(/не\s+дороже|подешевле|дешевле|подороже|дороже|поэкономнее|экономнее/i);
        const priceDirection = !comparison ? '' : /^не\s/i.test(comparison[0]) ? 'at-most'
          : /дороже/i.test(comparison[0]) ? 'more' : 'less';
        const remainder = comparison ? text.replace(comparison[0], '').toLowerCase().match(/\p{L}+/gu) || [] : [];
        const priceOnly = Boolean(comparison) && !/\d/.test(text) && remainder.every(word =>
          /^(?:ну|давай|возьми|возьмите|подбери|найди|поищи|замени|пожалуйста|немного|чуть|чуточку|всё|все|же|похожий|товар|вариант)$/.test(word));
        const budgetMessage = 'Бюджет набора — ' + cash(criteria.budget) + '.';
        if (replaced && priceDirection === 'more' && room <= replaced.price) {
          status.textContent = budgetMessage + ' Более дорогой товар не поместится в набор.';
          return;
        }
        const note = Object.entries(scentPatterns).find(([, pattern]) => pattern.test(text) &&
          !pattern.test(text.match(/без\s+([^,.!]+)/i)?.[1] || ''))?.[0];
        const targetNote = note || (priceOnly ? replaced?.editNote : undefined);
        let alternatives = state.liveItems.filter(item => item.category === replaced?.category);
        if (text && (!(replaced && priceOnly) || targetNote)) {
          status.textContent = 'Разбираем пожелание…';
          progress.hidden = false;
          let searchTerms = editSearchTerms(text, replaced, targetNote);
          if (!Object.keys(searchTerms).length) {
            const detail = replaced ? 'Исходная категория: ' + categoryName(replaced.category) + '. ' : '';
            const message = ('Подбери один товар. ' + detail + text + '. Бюджет до ' + room + ' рублей.').slice(0, 350);
            const plan = await chrome.runtime.sendMessage({type: 'catalog-search-plan', query: message, intent: 'product'}).catch(() => null);
            searchTerms = plan?.queries || {};
          }
          if (run !== request || !status.isConnected) return;
          const roles = Object.keys(searchTerms).filter(role => Object.hasOwn(liveSearchTerms, role)).slice(0, 3);
          if (!roles.length) {
            progress.hidden = true;
            status.textContent = 'Не удалось разобрать пожелание. Попробуйте назвать вид товара.';
            return;
          }
          status.textContent = 'Ищем товар в каталоге…';
          const query = {...criteria, rose: targetNote ? false : criteria.rose, searchTerms, usePlannedTerm: true};
          const found = await Promise.allSettled(roles.map(role => loadLiveCategory(role, query)));
          alternatives = found.flatMap(result => result.status === 'fulfilled' ? result.value : []);
        }
        if (run !== request || !status.isConnected) return;
        const available = [...new Map(alternatives.filter(item => !used.has(productIdentity(item)))
          .map(item => [productIdentity(item), item])).values()];
        const priceMatches = item => !replaced || (priceDirection === 'more' ? item.price > replaced.price
          : priceDirection === 'less' ? item.price < replaced.price : priceDirection === 'at-most' ? item.price <= replaced.price : true);
        let eligible = available.filter(item => item.price <= room && priceMatches(item));
        if (targetNote) {
          eligible = eligible.map(item => ({...item, editNote: targetNote}));
        }
        const needDetails = eligible.filter(item => (targetNote && !matchesScent(item, targetNote)) ||
          (criteria.ingredients?.length && !item.ingredients?.length));
        if (needDetails.length && !eligible.some(item => !reason(item, criteria))) {
          status.textContent = 'Проверяем характеристики товара…';
          const checks = needDetails.slice(0, 4);
          const quotes = await Promise.allSettled(checks.map(item => checkLiveItem(item)));
          if (run !== request || !status.isConnected) return;
          const verified = new Map(quotes.flatMap((result, index) => {
            if (result.status !== 'fulfilled' || result.value.available === false || !result.value.variantMatches) return [];
            const quote = result.value;
            const item = checks[index];
            return [[item.id, {...item, notes: quote.notes, ingredients: quote.ingredients, price: quote.amount ?? item.price}]];
          }));
          eligible = eligible.map(item => verified.get(item.id) || item);
        }
        progress.hidden = true;
        const matches = eligible.filter(item => item.price <= room && priceMatches(item) && !reason(item, criteria));
        status.textContent = matches.length ? '' : replaced && priceOnly && priceDirection === 'less'
          ? 'Из найденных в этой категории дешевле ' + cash(replaced.price) + ' ничего не подошло. ' + budgetMessage
          : !available.length ? 'В каталоге не нашлось других товаров по этому пожеланию.'
          : !eligible.length ? 'Найденные варианты не подошли по цене. ' + budgetMessage
          : targetNote ? 'Среди найденных товаров не подтвердили нужную ноту. Попробуйте другой вид товара.'
          : 'Ни один найденный товар не прошёл остальные условия набора.';
        for (const item of matches.slice(0, 5)) {
          results.append(button(productName(item) + ' · ' + cash(item.price), () => {
            const items = replaced ? offer.items.map(entry => entry.id === replaced.id ? item : entry) : [...offer.items, item];
            state.offerDrafts.set(key, items);
            renderSelectionResults();
          }, 'outline'));
        }
      }, 'Найти');
    editor.replaceChildren(title, container, status, progress, results);
    editor.hidden = false;
    input.focus();
  }

  function renderLoading(phase) {
    const titles = ['Разбираем запрос', 'Ищем в каталоге', 'Готовим выдачу'];
    const descriptions = ['Выделяем задачу и ограничения.',
      state.criteria.ingredients?.length ? 'Сверяем опубликованные составы.' : 'Подбираем карточки и цены ЛЭТУАЛЬ.',
      'Загружаем фотографии и готовим варианты.'];
    const panel = element('div', undefined, 'loading-panel');
    const main = element('div', undefined, 'loading-main');
    const status = element('div');
    status.setAttribute('role', 'status');
    status.append(element('h3', titles[phase]), element('p', descriptions[phase]));
    const rail = element('div', undefined, 'loading-rail');
    rail.setAttribute('aria-hidden', 'true');
    rail.append(element('span'));
    const steps = element('ol', undefined, 'loading-steps');
    for (const [index, name] of ['Разбор', 'Каталог', 'Подбор'].entries()) {
      const step = element('li', name, index === phase ? 'current' : index < phase ? 'done' : '');
      if (index === phase) step.setAttribute('aria-current', 'step');
      steps.append(step);
    }
    main.append(status, rail, steps);
    panel.append(main);
    if (loadingArt) {
      const art = element('img', undefined, 'loading-art');
      art.src = loadingArt;
      art.alt = '';
      art.width = 288;
      art.height = 192;
      panel.append(art);
    }
    selectionResults.append(panel);
  }

  function memoryControl() {
    const body = element('details', undefined, 'live-profile');
    body.append(element('summary', 'Мои предпочтения'));
    const budget = element('input');
    const previousPrice = element('input');
    for (const [control, value] of [[budget, saved.budget], [previousPrice, saved.previousPrice]]) {
      control.type = 'number';
      control.min = '1';
      control.max = '50000';
      control.value = value || '';
    }
    const receipt = select(Object.entries(receiving), saved.receiving || 'delivery');
    const fragrance = choice('Без отдушки', saved.fragrance === true);
    const light = choice('Лёгкая текстура крема', saved.light === true);
    const brand = element('input');
    const scent = element('input');
    const ingredients = element('input');
    brand.maxLength = 60;
    scent.maxLength = 45;
    ingredients.maxLength = 240;
    brand.value = saved.favoriteBrand || '';
    scent.value = saved.favoriteScent || '';
    ingredients.value = Array.isArray(saved.ingredients) ? saved.ingredients.join(', ') : '';
    const status = element('p', 'Сохраняются в этом браузере и применяются к подбору для себя.', 'muted');
    status.setAttribute('role', 'status');
    const actions = element('div', undefined, 'actions');
    actions.append(
      button('Сохранить', async () => {
        const amounts = [budget, previousPrice].filter(input => input.value);
        if (amounts.some(input => !input.validity.valid)) {
          status.textContent = 'Введите сумму от 1 до 50 000 ₽.';
          return;
        }
        const names = ingredientTerms(ingredients.value);
        if (ingredients.value.trim() && !names.length) {
          status.textContent = 'Укажите названия ингредиентов через запятую.';
          return;
        }
        const values = {...saved, budget: budget.valueAsNumber || null, previousPrice: previousPrice.valueAsNumber || null,
          receiving: receipt.value, fragrance: fragrance.input.checked, light: light.input.checked,
          favoriteBrand: brand.value.trim(), favoriteScent: scent.value.trim(), ingredients: names};
        if (await savePreferences(values)) {
          status.textContent = 'Сохранено. Настройки применятся к следующему запросу.';
          if (state.error && state.query) parseQuery(state.query);
        } else status.textContent = 'Браузер не разрешил сохранить настройки.';
      }, 'outline'),
      button('Сбросить', async () => {
        if (!await savePreferences({})) {
          status.textContent = 'Браузер не разрешил сбросить настройки.';
          return;
        }
        budget.value = '';
        previousPrice.value = '';
        brand.value = '';
        scent.value = '';
        ingredients.value = '';
        receipt.value = 'delivery';
        fragrance.input.checked = false;
        light.input.checked = false;
        status.textContent = 'Сохранённые предпочтения сброшены.';
      })
    );
    if (saved.reference) body.append(element('p', 'Ориентир: ' + saved.reference.title, 'muted'));
    body.append(label('Обычный бюджет, ₽', budget), label('Цена прошлого крема, ₽', previousPrice),
      label('Любимый бренд', brand), label('Любимый аромат или нота', scent), label('Исключить ингредиенты', ingredients),
      label('Получение', receipt), fragrance.wrapper, light.wrapper, actions, status);
    return body;
  }

  function renderStart() {
    selectionResults.append(element('p', 'Напиши, что ищешь и сколько готов потратить. Можно подобрать отдельные товары или сразу собрать набор.', 'welcome-copy'));
    const examplesRow = element('div', undefined, 'examples');
    for (const query of [examples.gift, examples.routine, examples.product]) {
      examplesRow.append(button(query, () => runSearchRequest(query, true, true), 'outline'));
    }
    selectionResults.append(examplesRow);
  }

  function renderSelection() {
    const gift = state.gift;
    const sectionGrid = element('div', undefined, 'selection set-layout' + (gift ? ' gift-layout' : ''));
    const left = element('div', undefined, 'selection-input');
    const tone = giftTone(state.query);
    if (gift) left.dataset.giftTone = tone;
    const summary = element('div', undefined, 'gift-summary');
    const occasion = gift && [
      [/8\s*(?:-?е\s*)?марта/i, '8 Марта'], [/новосель/i, 'Новоселье'], [/день рождения|дню рождения|др\b/i, 'День рождения'],
      [/нов(?:ый|ому) год|на нг\b/i, 'Новый год'], [/юбиле/i, 'Юбилей'], [/годовщин/i, 'Годовщина'], [/14\s*феврал/i, '14 февраля']
    ].find(([pattern]) => pattern.test(state.query))?.[1];
    const name = !state.query ? 'Что подберём?'
      : gift ? (/для\s+мамы|маме/i.test(state.query) ? 'Подарок для мамы' : tone === 'him' ? 'Подарок для него' : 'Подбор подарка')
      : state.intent === 'basket' ? 'Набор под твои условия' : 'Подбор товаров';
    if (occasion) summary.append(element('p', occasion, 'gift-occasion'));
    summary.append(heading(name));
    if (state.query) {
      if (gift) summary.append(chips, giftSelectionSummary);
      else summary.append(element('p', state.query, 'query-label'), chips);
    }
    const controls = element('div', undefined, 'gift-controls');
    const searchHelp = button(state.query ? 'Изменить запрос' : 'Перейти к поиску', () => {
      const input = document.querySelector(searchInputSelector);
      if (!input) return;
      input.scrollIntoView({block: 'center'});
      input.focus();
      input.select();
    }, 'text-button search-help');
    controls.append(searchHelp);
    if (state.query) controls.append(preferences);
    if (!gift) controls.append(memoryControl());
    if (state.cart) controls.append(button('Открыть подборку', () => show('cart'), 'primary back-to-cart'));
    left.append(summary, controls);

    const right = element('div', undefined, 'selection-output');
    resultsHeading.textContent = !state.query ? 'Попробуй в поиске' : gift ? 'Готовые наборы'
      : state.intent === 'basket' ? 'Варианты набора' : 'Подходящие товары';
    right.append(resultsHeading, selectionResults);
    sectionGrid.append(left, right);
    inner.replaceChildren(sectionGrid);
    renderSelectionResults();
  }

  function countLabel(count, forms) {
    return count.toLocaleString('ru-RU') + ' ' + forms[new Intl.PluralRules('ru').select(count)];
  }

  function productSize(item) {
    return item.variant || item.name.match(/(?:^|[\s,])(\d+(?:[.,]\d+)?\s*(?:мл|ml|г|g|шт\.?))\s*$/iu)?.[1];
  }

  function productFacts(item, noteStates) {
    const facts = element('div', undefined, 'product-facts');
    const row = element('div', undefined, 'product-fact-row');
    const size = productSize(item);
    if (size) row.append(element('span', size, 'product-fact-size'));
    if (item.ratingCount > 0) {
      row.append(element('span', countLabel(item.ratingCount, {one:'оценка', few:'оценки', many:'оценок', other:'оценок'}), 'product-rating-count'));
    }
    if (item.href) {
      const reviews = shopLink(item.category, item);
      const url = new URL(reviews.href);
      url.hash = 'reviews';
      reviews.href = url.href;
      reviews.className = 'product-review-link';
      reviews.textContent = 'Отзывы';
      reviews.setAttribute('aria-label', 'Отзывы о товаре «' + item.name + '»');
      row.append(reviews);
    }
    if (row.childElementCount) facts.append(row);
    if (item.notes) {
      facts.append(element('p', 'Ноты: ' + item.notes, 'product-note'));
    }
    const showNotes = !item.notes && ['perfume', 'perfumeMini'].includes(item.category);
    if (item.href && showNotes) {
      const key = `${item.href}#${item.variant || ''}`;
      const note = noteStates?.get(key) || {open: false};
      const detail = element('details', undefined, 'product-notes');
      detail.open = note.open;
      const status = element('p', 'Сверяем карточку товара…', 'product-note');
      status.setAttribute('role', 'status');
      detail.append(element('summary', 'Ноты аромата'), status);
      async function loadDetails() {
        note.open = detail.open;
        if (!detail.open) return;
        noteStates?.set(key, note);
        note.quote ||= checkLiveItem(item, 5000).catch(() => null);
        const quote = await note.quote;
        if (!quote) note.quote = null;
        if (!size && quote?.variantMatches && quote.variant && !row.querySelector('.product-fact-size')) {
          row.prepend(element('span', quote.variant, 'product-fact-size'));
        }
        status.textContent = quote?.variantMatches && quote.notes ? quote.notes : 'Ноты можно проверить на странице товара.';
      }
      detail.addEventListener('toggle', loadDetails);
      facts.append(detail);
    }
    return facts;
  }

  const productMediaJobs = new WeakMap();
  const productMediaObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      productMediaObserver.unobserve(target);
      productMediaJobs.get(target)?.();
    }
  }, {rootMargin:'180px'});

  function productCard(item, criteria, noteStates) {
    const card = element('article', undefined, 'product-card');
    const link = shopLink(item.category, item);
    link.className = 'product-link';
    link.replaceChildren();
    const media = element('div', undefined, 'product-media');
    const badge = element('span', undefined, 'gift-product-rating result-rating');
    paintGiftRating(badge, item);
    const showPhoto = photo => {
      const thumbnail = image({...item, photo}, 'result-photo', () => {
        media.dataset.hasPhoto = 'false';
        if (photo === item.photo) loadPhoto();
      });
      if (!thumbnail) return;
      media.prepend(thumbnail);
      media.dataset.hasPhoto = 'true';
    };
    const loadPhoto = async () => {
      if (!media.isConnected || !item.href) return;
      const quote = await catalogCardFacts(item, {photo: true});
      if (media.isConnected && quote?.photo && quote.photo !== item.photo) showPhoto(quote.photo);
    };
    showPhoto(item.photo);
    media.append(badge);
    link.append(media);
    if (!item.photo || !ratingValue(item) && item.ratingCount !== 0) {
      productMediaJobs.set(media, async () => {
        if (!media.isConnected) return;
        if (!item.photo) void loadPhoto();
        if (ratingValue(item) || item.ratingCount === 0 || !item.href) return;
        const quote = await catalogCardFacts(item, {photo: false, rating: true});
        if (media.isConnected && quote?.rating) paintGiftRating(badge, quote);
      });
      requestAnimationFrame(() => { if (media.isConnected) productMediaObserver.observe(media); });
    }
    const details = element('div', undefined, 'product-details');
    if (item.brand) details.append(element('p', item.brand, 'result-brand'));
    const title = element('h3', item.name);
    title.title = item.name;
    details.append(title);
    const facts = recommendationFacts(item, criteria);
    if (facts.length) details.append(element('p', facts[0], 'product-match'));
    const prices = element('div', undefined, 'product-prices');
    if (Number.isFinite(item.price)) prices.append(element('strong', cash(item.price), 'result-price'));
    if (item.available === false) prices.append(element('span', 'Нет в наличии', 'product-unavailable'));
    if (Number.isFinite(item.price) && item.oldPrice > item.price) {
      prices.append(element('del', cash(item.oldPrice), 'old-price'),
        element('span', '−' + Math.round((1 - item.price / item.oldPrice) * 100) + '%', 'sale-percent'));
    }
    link.append(details, prices);
    card.append(link, productFacts(item, noteStates));
    return card;
  }

  function addProduct(item, criteria) {
    const current = state.cart?.transfer ? null : state.cart;
    if (state.cart?.transferBusy) return;
    const cartCriteria = current?.criteria || {...criteria};
    const existing = current?.lines || [];
    const removed = existing.find(line => !line.active && line.item.id === item.id);
    const lines = removed
      ? existing.map(line => line === removed ? {...line, active: true} : line)
      : [...existing, {key: item.id, item, active: true, replaced: false}];
    const items = lines.filter(line => line.active).map(line => line.item);
    const blocked = reason(item, cartCriteria);
    if (blocked || !fitsBudget(items, cartCriteria)) {
      state.productMessage = 'Товар не добавлен: ' + (blocked || 'общая сумма превысит бюджет текущей корзины') + '.';
      renderSelectionResults();
      return;
    }
    const catalog = new Map([...(current?.catalog || []), ...state.liveItems].map(candidate => [candidate.id, candidate]));
    state.cart = {criteria: cartCriteria, lines, originalTotal: total(items, cartCriteria), catalog: [...catalog.values()]};
    if (!current) {
      state.editing = null;
      state.commandMessage = '';
      cartInput.input.value = '';
    }
    state.productMessage = 'В корзине позиций: ' + items.length + '. Итого ' + cash(total(items, cartCriteria)) +
      ' за товары.';
    if (!inner.querySelector('.back-to-cart')) {
      inner.querySelector('.gift-controls').append(button('Открыть подборку', () => show('cart'), 'primary back-to-cart'));
    }
    renderSelectionResults();
  }

  function chooseOffer(items, title) {
    if (state.cart?.transferBusy) return;
    const extra = /открытк/i.test(state.query) ? 'giftCard'
      : /подарочн[а-я]*\s+пакет|с пакетом/i.test(state.query) ? 'giftBag'
      : /коробк|(?:^|[^\p{L}])бокс/iu.test(state.query) ? 'giftBox' : '';
    state.cart = {
      criteria: {...state.criteria},
      lines: items.map(item => ({key: item.id, item, active: true, replaced: false})),
      originalTotal: total(items, state.criteria),
      catalog: [...state.liveItems],
      title,
      giftExtraRequested: state.criteria.gift ? extra : '',
      giftStyle: state.giftStyle || 'quiet', giftStyleSelected: state.giftStyleSelected
    };
    state.editing = null;
    state.commandMessage = '';
    cartInput.input.value = '';
    show('cart');
  }

  function activeItems() {
    return state.cart.lines.filter(line => line.active).map(line => line.item);
  }

  const cartInput = inputLine('',
    'Например, сыворотку убери, крем оставь',
    'Запрос для корзины', changeCartByText, 'Применить');
  const cartLines = element('div', undefined, 'cart-list');
  const order = element('section', undefined, 'order');
  const message = element('p', undefined, 'command-message');
  message.setAttribute('role', 'status');
  const commandExample = button('Сыворотку убери, крем оставь', () => changeCartByText('Сыворотку убери, крем оставь'), 'command-example');

  function tryUpdate(lines) {
    const selected = lines.filter(line => line.active).map(line => line.item);
    const criteria = state.cart.criteria;
    if (!fitsBudget(selected, criteria) && total(selected, criteria) >= total(activeItems(), criteria)) {
      state.commandMessage = 'После изменения итог превысит бюджет. Сначала уберите товар или выберите более дешёвый вариант.';
      renderCartContent();
      return false;
    }
    state.cart.lines = lines;
    state.editing = null;
    return true;
  }

  function changeCartByText(raw) {
    if (state.cart.detailBusy || state.cart.transfer) return;
    const clauses = raw.toLowerCase().replace(/ё/g, 'е').split(/[,;.]+|\s+и\s+/).filter(part => part.trim());
    let next = state.cart.lines;
    let count = 0;
    for (const clause of clauses) {
      const affected = next.filter(({item}) => {
        const pattern = patterns[item.category] || giftPatterns[item.category];
        return pattern ? new RegExp(pattern, 'i').test(clause) : clause.includes(itemLabel(item).toLowerCase());
      });
      const remove = /убер|удал|исключ/.test(clause);
      const keep = /остав|верн|включ/.test(clause);
      if (affected.length !== 1 || remove === keep) {
        state.commandMessage = 'Назовите товар и действие. Например, «сыворотку убери, крем оставь». Для выбора аналога нажмите «Заменить» у товара.';
        renderCartContent();
        return;
      }
      next = next.map(line => line.key === affected[0].key ? {...line, active: keep} : line);
      count++;
    }
    if (count && tryUpdate(next)) {
      state.commandMessage = raw.trim();
      cartInput.input.value = '';
      renderCartContent();
    }
  }

  function changeLine(line, active) {
    const next = state.cart.lines.map(current => current.key === line.key ? {...current, active} : current);
    if (tryUpdate(next)) {
      state.commandMessage = active ? 'Вернули ' + itemLabel(line.item) + '.' : 'Убрали ' + itemLabel(line.item) + '.';
      renderCartContent();
    }
  }

  function replacements(line, body) {
    const {criteria, catalog} = state.cart;
    const used = new Set(activeItems().map(item => item.id));
    const options = catalog.filter(candidate => candidate.category === line.item.category &&
      !used.has(candidate.id) && !reason(candidate, criteria))
      .filter(candidate => fitsBudget(activeItems().map(item => item === line.item ? candidate : item), criteria));
    const controls = element('div', undefined, 'replacement-options');
    if (!options.length) controls.append(element('p', 'Подходящих замен нет.', 'muted'));
    for (const candidate of options.slice(0, 6)) {
      controls.append(button(productName(candidate) + ' · ' + cash(candidate.price), () => {
        const next = state.cart.lines.map(current => current.key === line.key ? {...current, item: candidate, replaced: true} : current);
        if (tryUpdate(next)) {
          state.commandMessage = 'Заменили ' + itemLabel(line.item) + '.';
          renderCartContent();
        }
      }, 'outline'));
    }
    body.append(controls);
  }

  function amountRow(name, amount, className = '') {
    const row = element('div', undefined, 'amount-row ' + className);
    row.append(element('span', name), element('strong', typeof amount === 'number' ? cash(amount) : amount));
    return row;
  }

  async function verifyLiveCart() {
    const cart = state.cart;
    if (cart.detailBusy || cart.transferBusy) return;
    cart.detailBusy = true;
    cart.detailQuotes = new Map();
    const items = activeItems();
    renderCartContent();
    for (let offset = 0; offset < items.length; offset += 3) {
      const batch = items.slice(offset, offset + 3);
      const results = await Promise.allSettled(batch.map(item => checkLiveItem(item)));
      if (state.cart !== cart) return;
      for (let index = 0; index < batch.length; index++) {
        const item = batch[index];
        const quote = results[index].status === 'fulfilled' ? results[index].value : null;
        cart.detailQuotes.set(item.id, quote);
      }
    }
    cart.lines = cart.lines.map(line => {
      const quote = cart.detailQuotes.get(line.item.id);
      if (!line.active || !quote?.variantMatches || quote.amount === null || quote.available === false) return line;
      return {
        ...line,
        item: {...line.item, price: quote.amount, href: quote.href,
          variant: quote.variant || line.item.variant, photo: quote.photo || line.item.photo,
          listingPrice: line.item.listingPrice ?? line.item.price}
      };
    });
    cart.detailBusy = false;
    if (state.view === 'cart') renderCartContent();
  }

  function detailStatus(cart, item) {
    if (cart.detailBusy) return 'Сверяем карточку…';
    if (!cart.detailQuotes?.has(item.id)) return '';
    const quote = cart.detailQuotes.get(item.id);
    if (!quote) return 'Карточку не удалось проверить';
    if (quote.available === false) return 'На карточке товар недоступен';
    if (!quote.variantMatches) return 'Вариант отличается: ' + (quote.variant || 'уточните на карточке');
    if (quote.amount === null) return 'Цена карточки недоступна';
    const label = 'Цена сверена' + (quote.variant ? ' · ' + quote.variant : '');
    return item.listingPrice !== undefined && item.listingPrice !== quote.amount
      ? label + ' · в выдаче ' + cash(item.listingPrice) : label;
  }

  async function rememberItem(cart, item) {
    const quote = cart.detailQuotes?.get(item.id);
    const matches = quote?.variantMatches && quote.available === true;
    const values = {...saved, reference: {id: item.id, title: productName(item), category: item.category,
      variant: matches ? quote.variant || item.variant : '', scent: matches ? quote.scent || '' : '',
      price: matches ? quote.amount : null}};
    if (item.category === 'cream' && quote?.variantMatches && quote.amount === item.price) values.previousPrice = item.price;
    state.commandMessage = await savePreferences(values)
      ? 'Товар сохранён как ориентир для следующего подбора.' : 'Не удалось сохранить товар в этом браузере.';
    if (state.cart === cart && state.view === 'cart') renderCartContent();
  }

  async function transferToStore(cart, items) {
    cart.transfer = new Map();
    cart.transferBusy = true;
    renderCartContent();
    for (const item of items) {
      const result = await addLiveItem(item);
      cart.transfer.set(item.id, result);
      if (result !== 'added' && result !== 'already') break;
    }
    cart.transferBusy = false;
    if (state.cart === cart && state.view === 'cart') renderCartContent();
  }

  function renderCheckoutActions(cart, items) {
    const cartLink = element('a', 'Открыть корзину ЛЭТУАЛЬ', 'primary full store-cart');
    cartLink.href = new URL('/cart', location.origin).href;
    cartLink.target = '_blank';
    cartLink.rel = 'noopener noreferrer';
    if (cart.transferBusy) {
      const progress = element('p', 'Добавляем товары в корзину ЛЭТУАЛЬ…', 'live-status');
      progress.setAttribute('role', 'status');
      order.append(progress);
      return;
    }
    if (cart.transfer) {
      const transferred = [...cart.transfer.values()].filter(value => value === 'added' || value === 'already').length;
      const full = transferred === items.length;
      const result = element('p', full ? 'В корзине ЛЭТУАЛЬ все ' + items.length + ' позиции.'
        : 'Подтверждено ' + transferred + ' из ' + items.length + '. Откройте корзину, чтобы проверить остальные позиции.', full ? 'success' : 'alert');
      result.setAttribute('role', 'status');
      order.append(result, cartLink);
      return;
    }
    const verified = items.length && items.every(item => {
      const quote = cart.detailQuotes?.get(item.id);
      return quote?.variantMatches && quote.available === true && quote.amount === item.price && !reason(item, cart.criteria);
    });
    if (verified && fitsBudget(items, cart.criteria)) {
      order.append(button('Добавить в корзину ЛЭТУАЛЬ', () => transferToStore(cart, items), 'primary full'));
    } else if (!cart.detailBusy && items.length) {
      order.append(element('p', 'Для переноса нужна актуальная цена и подтверждённый вариант каждого товара. Карточки можно открыть по ссылкам в списке.', 'muted'));
    }
  }

  function renderCartContent() {
    rememberPicker();
    const cart = state.cart;
    const items = activeItems();
    const countLabel = items.length + ' ' + (items.length === 1 ? 'товар' : items.length === 0 ? 'товаров' : 'товара');
    const title = element('h2', 'Выбранные товары');
    title.append(element('span', countLabel, 'count'));
    cartLines.replaceChildren(title);
    for (const line of cart.lines) {
      const product = element('article', undefined, 'basket-item' + (line.active ? '' : ' removed'));
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.checked = line.active;
      checkbox.disabled = Boolean(cart.detailBusy || cart.transfer);
      checkbox.setAttribute('aria-label', (line.active ? 'Убрать ' : 'Вернуть ') + itemLabel(line.item));
      checkbox.addEventListener('change', () => changeLine(line, checkbox.checked));
      const thumbnail = image(line.item, 'cart-photo');
      const details = element('div', undefined, 'item-info');
      details.append(element('h3', productName(line.item)),
        element('span', !line.active ? 'Убрали' : line.replaced ? 'Заменили' : 'В подборке',
          'item-status' + (line.active ? ' selected' : ''))
      );
      if (line.active) {
        details.append(productFacts(line.item));
        const status = detailStatus(cart, line.item);
        if (status) details.append(element('p', status, 'detail-check'));
        const blocked = reason(line.item, cart.criteria);
        if (blocked) details.append(element('p', 'Не подходит: ' + blocked + '.', 'detail-check'));
      }
      const actions = element('div', undefined, 'actions item-actions');
      if (line.active && !cart.transfer && !cart.detailBusy) {
        actions.append(button('Заменить', () => {
          state.editing = state.editing === line.key ? null : line.key;
          renderCartContent();
        }));
      }
      if (line.active) actions.append(shopLink(line.item.category, line.item));
      if (line.active && !cart.criteria.gift && !cart.detailBusy && !cart.transfer) {
        const remembered = saved.reference?.id === line.item.id;
        const remember = button(remembered ? 'Сохранён' : 'Запомнить для подбора', () => rememberItem(cart, line.item));
        remember.disabled = remembered;
        actions.append(remember);
      }
      details.append(actions);
      if (state.editing === line.key) replacements(line, details);
      product.append(checkbox);
      if (thumbnail) product.append(thumbnail);
      product.append(details, element('strong', cash(line.item.price), 'basket-price'));
      cartLines.append(product);
    }
    message.textContent = state.commandMessage;
    message.hidden = !state.commandMessage;
    commandExample.hidden = Boolean(state.commandMessage) || Boolean(cart.detailBusy) ||
      !cart.lines.some(line => line.item.category === 'serum' && line.active) ||
      !cart.lines.some(line => line.item.category === 'cream');

    const amount = total(items, cart.criteria);
    cartInput.input.disabled = Boolean(cart.detailBusy || cart.transfer);
    cartInput.container.querySelector('button').disabled = Boolean(cart.detailBusy || cart.transfer);
    order.replaceChildren(element('h2', 'Итог подборки'));
    if (cart.originalTotal !== amount) order.append(amountRow('Было', cart.originalTotal, 'original'));
    const priced = items.filter(item => {
      const quote = cart.detailQuotes?.get(item.id);
      return quote?.variantMatches && quote.amount !== null && quote.available !== false;
    }).length;
    const availabilityIssue = items.some(item => cart.detailQuotes?.get(item.id)?.available === false);
    const criteriaIssue = items.some(item => reason(item, cart.criteria));
    order.append(amountRow('Сумма товаров', amount, 'total'));
    if (!cart.criteria.literalSearch || !cart.criteria.budgetAssumed) {
      order.append(amountRow('Лимит на товары', cart.criteria.budget),
        amountRow(amount > cart.criteria.budget ? 'Сверх лимита' : 'Осталось на товары',
          Math.abs(cart.criteria.budget - amount), 'remaining'));
    }
    order.append(amountRow(receiving[cart.criteria.receiving] || receiving.delivery, 'Рассчитает магазин', 'receiving'));
    if (cart.detailQuotes) {
      const status = element('p', cart.detailBusy ? 'Открываем карточки товаров…'
        : 'Цены сверены для ' + priced + ' из ' + items.length + ' товаров.', 'live-status');
      status.setAttribute('role', 'status');
      order.append(status);
    }
    if (availabilityIssue) order.append(element('p', 'Одна из карточек показывает, что товар недоступен. Замените или уберите его.', 'alert'));
    if (criteriaIssue) order.append(element('p', 'После сверки один из товаров выходит за условия подбора. Замените или уберите его.', 'alert'));
    if (!cart.transfer && items.length) {
      const check = button(cart.detailBusy ? 'Сверяем карточки…' : 'Сверить цены и варианты', verifyLiveCart, 'outline full check-prices');
      check.disabled = Boolean(cart.detailBusy);
      order.append(check);
    }
    renderCheckoutActions(cart, items);
    refreshGiftExtras(cart);
  }

  /*__GIFT_EXTRAS__*/
  /*__GIFT_STYLES__*/

  function renderCart() {
    const top = element('div', undefined, 'cart-heading');
    const titles = element('div');
    titles.append(heading(state.cart.criteria.gift ? state.cart.title : 'Корзина с помощником'));
    top.append(titles, button('К подбору', () => show('selection'), 'text-button back-link'));
    const grid = element('div', undefined, 'checkout');
    const left = element('div', undefined, 'cart-column');
    if (!state.cart.transfer) {
      left.append(cartInput.container, message, commandExample);
    }
    left.append(cartLines);
    if (!state.cart.transfer) {
      if (state.cart.criteria.gift || state.cart.asGift) left.append(renderGiftExtras(state.cart));
      else if (activeItems().length) left.append(button('Оформить как подарок', () => {
        state.cart.asGift = true;
        state.cart.giftStyle = giftStyleFromQuery(state.query);
        renderCart();
        left.querySelector('.gift-extras summary')?.focus({preventScroll: true});
      }, 'outline gift-toggle'));
    }
    grid.append(left, order);
    inner.replaceChildren(top, grid);
    renderCartContent();
  }

  function render() {
    section.classList.toggle('cart-screen', state.view === 'cart');
    if (state.view === 'cart') renderCart();
    else renderSelection();
  }

  let hiddenNativeResult;
  function syncNativeResults() {
    const listing = document.querySelector('.re-search-content');
    const page = listing?.closest('.re-search-page');
    const target = !host.hidden && state.query && (page && !page.contains(host) ? page : listing);
    if (hiddenNativeResult?.node === target) return;
    if (hiddenNativeResult) {
      const {node, value, priority} = hiddenNativeResult;
      if (value) node.style.setProperty('display', value, priority);
      else node.style.removeProperty('display');
      hiddenNativeResult = null;
    }
    if (target) {
      hiddenNativeResult = {node: target, value: target.style.getPropertyValue('display'), priority: target.style.getPropertyPriority('display')};
      target.style.setProperty('display', 'none', 'important');
    }
  }
  let pending = false;
  const observer = new MutationObserver(() => {
    syncNativeResults();
    if (pending || host.isConnected) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      mount();
    });
  });
  observer.observe(document.body, {childList: true, subtree: true});
  const previousPicker = await chrome.runtime.sendMessage({type: 'load-picker'}).catch(() => null);
  bootstrap.open = open;
  render();
  open();
})();

