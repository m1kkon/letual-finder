const liveCatalog = new Map();
const catalogJobs = [];
let activeCatalogJobs = 0;

function runCatalogJobs() {
  while (activeCatalogJobs < 5 && catalogJobs.length) {
    const {load, resolve, reject} = catalogJobs.shift();
    activeCatalogJobs++;
    Promise.resolve().then(load).then(resolve, reject).finally(() => {
      activeCatalogJobs--;
      runCatalogJobs();
    });
  }
}

function queueCatalogJob(load) {
  return new Promise((resolve, reject) => {
    catalogJobs.push({load, resolve, reject});
    runCatalogJobs();
  });
}

const catalogBackupPrefixes = {makeupPouch: 'дорожная', lipCare: 'увлажняющий'};
const liveSearchTerms = {
  cream: 'увлажняющий крем для лица',
  serum: 'сыворотка для лица',
  balm: 'бальзам для тела',
  cleanser: 'пенка для умывания',
  spf: 'солнцезащитный крем для лица',
  perfume: 'парфюмерная вода',
  lipstick: 'помада для губ',
  mascara: 'тушь для ресниц',
  deodorant: 'дезодорант мужской',
  aftershave: 'бальзам после бритья',
  catalog1: '', catalog2: '', catalog3: '', catalog4: '', catalog5: '', catalog6: '',
  roseHand: 'крем для рук роза',
  roseShower: 'гель для душа роза',
  roseBody: 'крем для тела роза',
  roseBath: 'соль для ванны роза',
  roseCandle: 'ароматическая свеча роза',
  diffuser: 'ароматический диффузор',
  roomSpray: 'спрей для дома',
  homeSachet: 'ароматическое саше',
  makeupPouch: 'косметичка',
  lipCare: 'бальзам для губ',
  perfumeMini: 'миниатюра парфюма',
  servingTray: 'поднос сервировочный',
  giftBox: 'подарочная коробка',
  giftBag: 'подарочный пакет',
  giftCard: 'поздравительная открытка'
};
const roseMention = /(?:^|[^\p{L}])(?:роз(?:а|ы|е|у|ой|ою)?|roses?|rose)(?=$|[^\p{L}])/iu;
const giftCategories = {
  roseHand: 'Крем для рук', roseShower: 'Гель для душа', roseBody: 'Крем для тела',
  roseBath: 'Соль для ванны', roseCandle: 'Свеча'
};
const giftCategoryNames = {...giftCategories, diffuser: 'Диффузор', makeupPouch: 'Косметичка',
  roomSpray: 'Спрей для дома', homeSachet: 'Ароматическое саше', lipCare: 'Бальзам для губ', perfumeMini: 'Мини-парфюм',
  servingTray: 'Поднос'};
const homeGiftRecipes = [
  {title: 'Свеча и диффузор для комнаты', categories: ['diffuser', 'roseCandle']},
  {title: 'Интерьерный спрей и саше', categories: ['roomSpray', 'homeSachet']},
  {title: 'Свеча и интерьерный спрей', categories: ['roseCandle', 'roomSpray']},
  {title: 'Диффузор и саше для дома', categories: ['diffuser', 'homeSachet']}
];
const homeGiftRoles = [...new Set(homeGiftRecipes.flatMap(recipe => recipe.categories))];
const homeGiftContext = /уютн[а-я]*\s+вечер|вечер\s+дома|атмосфер[а-я]*\s+(?:для\s+)?дома|аромат[а-я]*\s+для\s+дома|для\s+(?:квартиры|интерьера)|новосель/i;
const giftContexts = [
  {matches: /чита[тье]|книг|читает|с книгой/i,
    catalogQuery: 'плед', searchTerms: {catalog1:'полотенце кухонное', catalog2:'подушка декоративная', catalog3:'плед', catalog4:'кружка керамическая',
      catalog5:'лампа настольная', catalog6:'чайник заварочный'},
    fallbackSearches: {catalog1:'кухонное полотенце', catalog2:'подушка', catalog3:'плед флисовый', catalog4:'кружка', catalog6:'чайник', diffuser:'диффузор', servingTray:'поднос'}, recipes: [
      {title: 'Глава в любимом кресле', categories: ['catalog3', 'catalog4'], optional: ['catalog2']},
      {title: 'Ещё одна глава перед сном', categories: ['catalog5', 'roseCandle'], optional: ['catalog2', 'catalog4']},
      {title: 'Свет у кресла', categories: ['catalog5', 'catalog2'], optional: ['catalog3']},
      {title: 'Чай на пару глав', categories: ['catalog6', 'catalog4'], optional: ['catalog1']},
      {title: 'Поднос для воскресного завтрака', categories: ['servingTray', 'catalog4'], optional: ['catalog1'], when: homeGiftContext},
      {title: 'Аромат в новом доме', categories: ['diffuser', 'catalog2'], optional: ['catalog3', 'roseCandle'], when: homeGiftContext}
    ]},
  {matches: /спортзал|трениров|фитнес|йог[ауие]/i,
    catalogQuery: 'спортивная бутылка', searchTerms: {catalog4:'бутылка для воды',catalog5:'полотенце',catalog6:'повязка для волос'}, recipes: [
      {title: 'В сумку на тренировку', categories: ['catalog4','catalog5']},
      {title: 'Для волос после тренировки', categories: ['catalog6','makeupPouch']}
    ]},
  {matches: homeGiftContext,
    catalogQuery: 'ароматы для дома', recipes: homeGiftRecipes},
  {matches: /поездк|путешеств|в дорогу|командировк|ручн[а-я]*\s+клад/i,
    catalogQuery: 'косметичка', recipes: [
      {title: 'В дорогу', categories: ['makeupPouch', 'perfumeMini', 'lipCare']},
      {title: 'Дорожные мелочи', categories: ['makeupPouch', 'lipCare']},
      {title: 'Любимый аромат в дорогу', categories: ['makeupPouch', 'perfumeMini']}
    ]},
  {matches: /вечеринк|выход\s+в\s+свет|вечерн[а-я]*\s+макияж/i,
    catalogQuery: 'парфюмерная вода', recipes: [
      {title: 'На выход', categories: ['perfumeMini', 'lipstick']},
      {title: 'Акцент на глаза', categories: ['mascara', 'lipCare']}
    ]}
];
const contextRecipes = (context, text) => context?.recipes.filter(recipe => !recipe.when || recipe.when.test(text));
const recipeRoles = recipes => [...new Set(recipes.flatMap(recipe => [...recipe.categories, ...(recipe.optional || [])]))];
const giftExtras = {giftBox: 'Коробка', giftBag: 'Пакет', giftCard: 'Открытка'};
const giftSets = [
  {title: 'Уход после душа', categories: ['roseShower', 'roseBody', 'roseHand'],
    note: 'Гель для душа и два средства для ухода за телом и руками.'},
  {title: 'Вечер в домашнем спа', categories: ['roseBath', 'roseCandle', 'roseBody'],
    note: 'Соль и свеча для ванны, крем для тела после.'},
  {title: 'Ванна и уход за руками', categories: ['roseBath', 'roseHand'],
    note: 'Соль для ванны и крем для рук.'},
  {title: 'Ароматный вечер', categories: ['roseShower', 'roseCandle'],
    note: 'Гель для душа и ароматическая свеча.'}
];
const mensGiftSearch = {roseShower: 'гель для душа мужской', deodorant: 'дезодорант мужской',
  aftershave: 'бальзам после бритья', perfume: 'духи мужские'};
const mensGiftSets = [
  {title: 'На каждый день', categories: ['roseShower', 'deodorant']},
  {title: 'Душ и уход после бритья', categories: ['roseShower', 'aftershave']},
  {title: 'Аромат и уход', categories: ['perfume', 'roseShower']},
  {title: 'Два средства для ухода', categories: ['deodorant', 'aftershave']}
];
const generalGiftSets = [
  {title: 'Парфюм и косметичка в дорогу', categories: ['perfumeMini', 'makeupPouch']},
  {title: 'Аромат для дома', categories: ['diffuser', 'roseCandle']},
  {title: 'Уход для рук и губ', categories: ['roseHand', 'lipCare']}
];
const fragranceGiftSets = [
  {title: 'Парфюм и уход', categories: ['perfume', 'roseBody', 'roseHand']},
  {title: 'Аромат для неё и для дома', categories: ['perfume', 'roseCandle']},
  {title: 'Парфюм и уход для душа', categories: ['perfume', 'roseShower']}
];
const liveAttributes = [
  {name: 'Гиалуроновая кислота', term: 'гиалуроновая кислота', match: /гиалурон|hyaluronic/i},
  {name: 'Витамин C', term: 'витамин C', match: /витамин[а-я]*\s+[сc](?!\p{L})|vitamin\s*c(?!\p{L})|аскорбин/iu},
  {name: 'Ниацинамид', term: 'ниацинамид', match: /ниацинамид|niacinamide/i},
  {name: 'Для сухой кожи', term: 'для сухой кожи', match: /сух[а-я]*\s+(?:и\s+чувствительн[а-я]*\s+)?кож|dry skin/i},
  {name: 'Для чувствительной кожи', term: 'для чувствительной кожи', match: /чувствительн[а-я]*\s+кож|sensitive skin/i}
];
const liveCategoryPatterns = {
  cream: /крем/i,
  serum: /сыворотк|serum/i,
  balm: /бальзам|balm/i,
  cleanser: /пенк|гель для умывания|cleanser/i,
  spf: /spf|солнцезащит/i,
  perfume: /(?:туалетн|парфюмерн|парфюмированн|одеколон|духи|eau de parfum|eau de toilette)/i,
  lipstick: /помад|lipstick/i,
  mascara: /туш[ьи].*ресниц|mascara/i,
  deodorant: /дезодорант|антиперспирант|deodorant/i,
  aftershave: /после бритья|after.?shave/i,
  roseHand: /крем[^,.]{0,28}для рук|hand cream/i,
  roseShower: /гель(?:-масло)? для душа|body wash|shower gel/i,
  roseBody: /крем[^,.]{0,30}для тела|body cream/i,
  roseBath: /соль[^,.]{0,25}для ванн|bath salt/i,
  roseCandle: /свеч[аиуые]|candle/i,
  showerCare: /для\s+душа|shower\s+(?:gel|oil|foam)|body\s+wash/i,
  bodyCare: /для\s+(?:тела|ванн[а-я]*)|body\s+(?:cream|lotion|butter|scrub)|bath\s+(?:salt|oil|bomb)/i,
  diffuser: /диффузор|reed diffuser/i,
  roomSpray: /(?:спрей|мист).*(?:для дома|для текстиля|для белья|для подуш|интерьерн)|интерьерн.*спрей|room\s+(?:spray|mist)/i,
  homeSachet: /саше|sachet/i,
  makeupPouch: /косметичк|cosmetic\s+(?:bag|pouch)/i,
  lipCare: /бальзам[^,.]{0,25}для губ|lip balm/i,
  perfumeMini: /миниатюр|пробник|travel\s+(?:size|spray)|(?:духи|туалетн[а-я]*\s+вод|парфюмерн[а-я]*\s+вод).*\b(?:[1-9]|1\d)\s*мл/i,
  servingTray: /(?<!\p{L})поднос(?!\p{L})/iu,
  giftBox: /подарочн[а-я]*\s+(?:пуст[а-я]*\s+)?коробк|коробк[^,.]{0,28}(?:подарочн|для\s+(?:упаковк|подарк))|gift\s+box/i,
  giftBag: /подарочн[а-я]*\s+пакет|пакет[^,.]{0,28}(?:подарочн|для\s+подарк|small|medium|large)|gift\s+bag/i,
  giftCard: /открытк[а-я]*/i
};
const liveIrrelevantPatterns = {
  cream: /тональн|кушон|(?:^|\s)(?:bb|cc)\s|для рук|для тела|для волос|для ног|депиляц|hair removal|для бритья|после бритья/i,
  serum: /для волос|для ресниц|для бровей/i,
  balm: /для губ|для волос|после бритья|для бороды|скраб|разогревающ|охлаждающ|для массажа/i,
  cleanser: /для волос|для тела/i,
  spf: /для волос/i,
  perfume: /для дома|для волос|для белья|мист|спрей для тела/i,
  lipstick: /для бровей|карандаш/i,
  mascara: /для бровей|кисть/i,
  roseHand: /мыло|маркер|вазелин/i,
  roseShower: /шампунь/i,
  roseBody: /для рук|для лица|хайлайтер|разогревающ|депиляц|hair removal/i,
  roseBath: /пищевая|для душа/i,
  roseCandle: /набор|подсвечник/i,
  diffuser: /для волос|фен|палочки\s+для\s+диффузор/i,
  roomSpray: /для волос|для тела|для лица|от насекомых/i,
  homeSachet: /порошок|шампунь|сыворотка|маска для|соль для ванн|стиральн/i,
  perfumeMini: /для дома|для волос|крем|шампунь/i,
  giftBox: /набор|календар|шкатул|органайзер/i,
  giftBag: /набор|пакетик для|подарок при/i,
  giftCard: /сертификат|сувенир|домик/i
};
function liveSearchUrl(category, terms = [], term = liveSearchTerms[category]) {
  const url = new URL('/search', location.origin);
  url.searchParams.set('Ntt', [term, ...terms].join(' '));
  return url;
}

function readRubleAmount(label) {
  const amount = label?.trim().match(/^(\d[\d \u00a0\u202f]*)\s*₽$/);
  return amount ? Number(amount[1].replace(/\s/g, '')) : null;
}

function readRating(label) {
  return label?.trim().match(/^(?:[1-4](?:[.,]\d{1,2})?|5(?:[.,]0{1,2})?)$/)?.[0] || '';
}

function readPublicCount(label) {
  const value = label?.trim().match(/^(\d[\d \u00a0\u202f]*)(?:\s+(?:оцен\p{L}*|отзыв\p{L}*))?$/iu);
  if (!value) return null;
  const count = Number(value[1].replace(/\s/g, ''));
  return Number.isSafeInteger(count) ? count : null;
}

function publicImage(node) {
  if (!node) return '';
  return [node.currentSrc, node.getAttribute('src'), node.getAttribute('data-src'),
    node.getAttribute('content'), ...(node.getAttribute('srcset') || node.getAttribute('data-srcset') || '')
      .split(',').map(entry => entry.trim().split(/\s+/)[0]).reverse()]
    .find(url => /^https:\/\/i\.letu\.ru\//i.test(url || '')) || '';
}

function visibleAverage(node) {
  if (!node) return null;
  for (const value of ['content', 'data-rating', 'data-at-product-rating', 'data-at-rating', 'aria-label', 'title']
    .map(name => node.getAttribute(name)).concat(node.textContent.trim())) {
    const average = readRating(value) || readRating(value?.match(/(?:рейтинг|средняя оценка)\s*[:–—]?\s*([1-5](?:[.,]\d+)?)(?![\d.,])/i)?.[1]);
    if (average) return average;
  }
  return null;
}

const homeProductTypes = [
  [/^(?:полотенце кухонное|кухонное полотенце)/i, /(?:кухонн\p{L}*.*полотенц|полотенц.*(?:кухонн|для кухни))/iu],
  [/^плед(?:\s|$)/i, /(?<!\p{L})плед(?!\p{L})/iu],
  [/^подушка(?:\s|$)/i, /(?<!\p{L})подушка(?!\p{L})/iu, /наволочк|чехол|подушечка для/i],
  [/^лампа настольная/i, /(?:настольн\p{L}*.*(?:ламп|светильник)|(?:ламп|светильник).*настольн)/iu, /лампочк/i],
  [/^кружка(?:\s|$)/i, /(?<!\p{L})кружк(?:а|и|у)(?!\p{L})/iu, /(?:крышка|подставка)\s+(?:для|под)/i],
  [/^чайник(?:\s|$)/i, /(?<!\p{L})чайник(?!\p{L})/iu, /электр|фильтр\s+для/i]
];

function readLiveCards(doc, category, requireRose, term, limit = 16, listing = doc, includeUnavailable = false) {
  const candidates = [];
  const seen = new Set();
  const genericWord = /^catalog[1-6]$/.test(category) ? term.match(/[\p{L}\p{N}]{3,}/u)?.[0]?.toLowerCase() : '';
  const genericRoot = genericWord && genericWord.length > 4 ? genericWord.slice(0, -1) : genericWord;
  const homeType = genericRoot && homeProductTypes.find(([pattern]) => pattern.test(term));
  for (const card of listing.querySelectorAll('a[data-at-product-list-item][href^="/product/"]')) {
    const name = card.querySelector('[data-at-product-tile-title]')?.textContent.trim();
    const brand = card.querySelector('[data-at-product-tile-brand]')?.textContent.trim() || '';
    const priceBlock = card.querySelector('[data-at-price]');
    const label = priceBlock?.querySelector('.re-product-tile-price__text--actual')?.textContent.trim();
    const description = name + ' ' + (card.querySelector('[data-at-le-picture]')?.getAttribute('alt') || '');
    const categoryMatches = !category || (homeType ? homeType[1].test(description) && !homeType[2]?.test(name)
      : genericRoot ? name?.toLowerCase().includes(genericRoot) : liveCategoryPatterns[category]?.test(description));
    if (!name || !categoryMatches || liveIrrelevantPatterns[category]?.test(name)) continue;
    if (requireRose && !roseMention.test(name)) continue;
    const amount = readRubleAmount(label);
    const outOfStock = /нет в наличии|распродан/i.test(priceBlock?.textContent || '');
    const available = !outOfStock && Boolean(card.querySelector('[data-at-add-to-cart-button="true"]:not([disabled])'));
    if (amount === null && !outOfStock || !available && !includeUnavailable) continue;
    const url = new URL(card.getAttribute('href'), location.origin);
    const id = card.getAttribute('data-at-product-list-item');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const picture = card.querySelector('img[data-at-le-picture]');
    const sources = [...card.querySelectorAll('source[srcset], img[srcset], img[data-srcset]')]
      .flatMap(node => (node.getAttribute('srcset') || node.getAttribute('data-srcset') || '').split(','))
      .map(entry => entry.trim().split(/\s+/)[0]);
    const thumbnail = sources.reverse().find(url => /^https:\/\/i\.letu\.ru\//i.test(url || '')) ||
      publicImage(picture || card.querySelector('img'));
    const oldPrice = readRubleAmount(card.querySelector('[data-at-price] .re-product-tile-price__text--old')?.textContent);
    const rating = visibleAverage(card.querySelector('[itemprop="ratingValue"], [data-at-product-rating], [data-at-rating], .re-product-tile-rating__value'));
    const ratingCount = readPublicCount(card.querySelector('.re-product-tile-rating > span')?.textContent);
    const variant = card.querySelector('.re-product-tile-variants__item--active')?.textContent.trim();
    const displayedVolume = variant && card.querySelector('.re-product-tile-variants__list')?.textContent.match(/мл|шт|(?<![а-я])г(?![а-я])/i)?.[0];
    candidates.push({
      id: 'live:' + id, category: category || inferCatalogCategory(name), name, brand, href: url.href, source: 'live',
      price: amount, available,
      oldPrice: oldPrice > amount ? oldPrice : null,
      rating, ratingCount,
      catalogRank: candidates.length,
      photo: thumbnail || '',
      variant: displayedVolume ? variant + ' ' + displayedVolume : variant || '',
      fragranceFree: /без отдуш|без ароматизатор|fragrance[- ]free|unscented/i.test(name),
      light: /л[её]гк[а-я]*\s+текстур|флюид/i.test(name)
    });
    if (candidates.length === limit) break;
  }
  return candidates;
}

function inferCatalogCategory(name) {
  const specific = ['roseHand', 'roseBody', 'roseShower', 'roseBath', 'roseCandle', 'diffuser', 'roomSpray', 'homeSachet',
    'makeupPouch', 'lipCare', 'perfumeMini', 'spf', 'perfume', 'cream', 'serum', 'balm', 'cleanser', 'lipstick', 'mascara',
    'deodorant', 'aftershave'];
  return specific.find(key => liveCategoryPatterns[key]?.test(name) && !liveIrrelevantPatterns[key]?.test(name)) || 'catalog';
}

function nativeCatalogUrl(href) {
  if (!href) return null;
  const url = new URL(href, location.origin);
  return url.origin === location.origin && /^\/search(?:\/page-\d+)?\/?$/.test(url.pathname) ? url : null;
}

function nativeCategoryLinks(doc) {
  return [...doc.querySelectorAll('.re-filter-category-link__label[href]')].flatMap(link => {
    const url = new URL(link.getAttribute('href'), location.origin);
    if (url.origin !== location.origin || !/^\/(?:browse|search)(?:\/|$)/.test(url.pathname)) return [];
    const name = link.textContent.trim();
    return name ? [{name, href:url.href, active:link.classList.contains('re-filter-category-link__label--active'), link}] : [];
  });
}

const nativeFacetGroups = doc => [...doc.querySelectorAll('.le-accordion--filters')].flatMap(group => {
  const title = group.querySelector('.le-accordion__title')?.textContent.trim();
  const more = [...group.querySelectorAll('.re-filter-multiselect__more-n-less')]
    .find(button => /^показать/i.test(button.textContent.trim()));
  const options = [...group.querySelectorAll('.re-filter-option-checkbox')].flatMap(label => {
    const input = label.querySelector('input[type="checkbox"]');
    const name = label.querySelector('.re-filter-option-checkbox__text')?.textContent.trim() || label.textContent.trim();
    return input && name ? [{name, checked: input.checked, input}] : [];
  });
  const range = [...group.querySelectorAll('input[type="number"]')].filter(input => !input.disabled);
  return title && (options.length || range.length === 2) ? [{title, options, more, range:range.length === 2 ? range : []}] : [];
});

function readCatalogPage(url, category, action) {
  let started = 0;
  let clicked = false;
  let expanded = false;
  let filterReady = 0;
  let actionSource = '';
  const term = url.searchParams.get('Ntt') || '';
  return readPublicPage(url, 'Каталог ЛЭТУАЛЬ', doc => {
    const listing = doc.querySelector('.re-search-content') || doc;
    const snapshotUrl = nativeCatalogUrl(doc.location.href);
    if (!snapshotUrl) return null;
    if (action && !clicked) {
      const link = action.category && nativeCategoryLinks(doc).find(entry => entry.href === action.category)?.link;
      const group = action.group && nativeFacetGroups(doc).find(group => group.title === action.group);
      if (!link && !group) return null;
      filterReady ||= Date.now();
      if (Date.now() - filterReady < 900) return null;
      actionSource = snapshotUrl.href;
      if (link) link.click();
      else if (action.range) {
        const input = group.range[action.range.index];
        if (!input) return null;
        input.value = action.range.value;
        input.dispatchEvent(new doc.defaultView.Event('input', {bubbles:true}));
        input.dispatchEvent(new doc.defaultView.Event('change', {bubbles:true}));
        input.dispatchEvent(new doc.defaultView.FocusEvent('blur'));
      } else {
        const option = group.options.find(entry => entry.name === action.name);
        if (!expanded && group.more && (action.expand || !option)) {
          group.more.click();
          expanded = true;
          if (!action.expand) return null;
        } else if (option) option.input.click();
        else if (!action.expand) return null;
      }
      clicked = true;
      return null;
    }
    if (action && !action.expand && snapshotUrl.href === actionSource) return null;
    if (action?.expand && nativeFacetGroups(doc).find(group => group.title === action.group)?.more) return null;
    const cardsExist = listing.querySelector('a[data-at-product-list-item] [data-at-product-tile-title]');
    const empty = listing.querySelector('.re-empty-result');
    if (!cardsExist && !empty) return null;
    started ||= Date.now();
    if (Date.now() - started < (action ? 950 : 450)) return null;
    const items = readLiveCards(doc, category, false, term, Infinity, listing, true);
    const categoryLinks = nativeCategoryLinks(doc).map(({name, href, active}) => ({name, href, active}));
    const pagination = [...doc.querySelectorAll('.le-pagination__link[href], .le-pagination a[href], a[rel="next"]')];
    const pageNumber = Number(snapshotUrl.pathname.match(/\/page-(\d+)/)?.[1] || 1);
    const next = pagination.find(link => link.rel === 'next' ||
      /впер[её]д|следующ/i.test(link.getAttribute('aria-label') || link.textContent)) ||
      pagination.find(link => Number(nativeCatalogUrl(link.href)?.pathname.match(/\/page-(\d+)/)?.[1]) === pageNumber + 1);
    const count = (listing.textContent || '').slice(0, 1000)
      .match(/найден[оаы]?\s*(\d[\d \u00a0\u202f]*)\s*(?:вариант|товар)/i);
    const groups = nativeFacetGroups(doc).map(({title, options, more, range}) => ({
      title, more: Boolean(more), options: options.map(({name, checked}) => ({name, checked})),
      range: range.map(({value, min, max, placeholder}) => ({value, min, max, placeholder}))
    }));
    return {url: snapshotUrl.href, items, next: nativeCatalogUrl(next?.getAttribute('href'))?.href || '',
      total: readPublicCount(count?.[1]), categories: categoryLinks, groups};
  }, 9000, pathname => Boolean(nativeCatalogUrl(pathname)));
}

function requiresRose(category, criteria) {
  return criteria.rose && category !== 'makeupPouch' && criteria.focusCategory !== category &&
    (!criteria.ai && !criteria.contextual || roseMention.test(criteria.searchTerms?.[category] || ''));
}

function loadLiveCategory(category, criteria, timeoutMs) {
  const plannedTerm = criteria.searchTerms?.[category];
  const terms = [
    ...(criteria.fragrance && category !== 'makeupPouch' && !/без отдуш|без ароматизатор/i.test(plannedTerm || '') ? ['без отдушки'] : []),
    ...(!plannedTerm ? (criteria.attributes || []).map(attribute => attribute.term) : [])
  ];
  const requireRose = Boolean(requiresRose(category, criteria));
  const url = liveSearchUrl(category, terms, plannedTerm);
  const term = url.searchParams.get('Ntt');
  const key = JSON.stringify([category, term, requireRose]);
  const cached = liveCatalog.get(key);
  if (cached && Date.now() - cached.time < 120000) return cached.promise;

  const current = new URL(location.href);
  if (current.pathname === url.pathname &&
      current.searchParams.get('Ntt')?.toLowerCase() === term.toLowerCase()) {
    const cards = readLiveCards(document, category, requireRose, term);
    if (cards.length) {
      liveCatalog.set(key, {time: Date.now(), promise: Promise.resolve(cards)});
      return Promise.resolve(cards);
    }
  }

  let cardsSeenAt = 0;
  let emptySeenAt = 0;
  let snapshot = [];
  const request = readPublicPage(url, 'Выдача ЛЭТУАЛЬ: ' + term, doc => {
    const cards = readLiveCards(doc, category, requireRose, term);
    const settledListing = !cards.length && (doc.querySelector('.re-search-content .re-empty-result') ||
      doc.querySelector('a[data-at-product-list-item] [data-at-price] .re-product-tile-price__text--actual'));
    if (settledListing) {
      emptySeenAt ||= Date.now();
      if (Date.now() - emptySeenAt >= 850) return [];
    } else emptySeenAt = 0;
    if (cards.length) {
      snapshot = cards;
      cardsSeenAt ||= Date.now();
      const photos = cards.filter(item => item.photo).length;
      if (photos < Math.min(5, cards.length) && Date.now() - cardsSeenAt < 2200) {
        const firstMissing = cards.find(item => !item.photo);
        const tile = [...doc.querySelectorAll('a[data-at-product-list-item]')]
          .find(node => 'live:' + node.dataset.atProductListItem === firstMissing?.id);
        const window = doc.defaultView;
        if (tile && window) window.scrollTo(0, Math.max(0, window.scrollY + tile.getBoundingClientRect().top - 200));
        return null;
      }
    }
    return cards.length ? cards : null;
  }, timeoutMs).catch(error => {
    if (liveCatalog.get(key)?.promise === request) liveCatalog.delete(key);
    if (snapshot.length) return snapshot;
    throw error;
  });
  liveCatalog.set(key, {time: Date.now(), promise: request});
  return request;
}

async function fillMissingCatalogPhotos(items, limit) {
  const missing = [...new Map(items.filter(item => !item.photo).map(item => [item.id, item])).values()].slice(0, limit);
  const results = await Promise.all(missing.map(async item => [item.id, (await catalogCardFacts(item))?.photo]));
  const photos = new Map(results.filter(([, photo]) => photo));
  return items.map(item => photos.has(item.id) ? {...item, photo: photos.get(item.id)} : item);
}

function readPublicPage(url, title, read, timeoutMs = 12500, acceptPath) {
  if (url.origin !== location.origin) return Promise.reject(new Error('Ссылка ведёт на другой сайт.'));
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;opacity:0;z-index:-1;pointer-events:none;border:0;';
  frame.src = url.href;

  return new Promise((resolve, reject) => {
    function finish(result) {
      clearInterval(poll);
      clearTimeout(timeout);
      frame.remove();
      if (result) resolve(result);
      else reject(new Error('Не удалось загрузить содержимое страницы.'));
    }
    const poll = setInterval(() => {
      try {
        const doc = frame.contentDocument;
        if (!doc || doc.location.origin !== url.origin) return;
        const path = doc.location.pathname;
        const expected = acceptPath ? acceptPath(path) : path === url.pathname || path.startsWith(url.pathname + '/sku/');
        if (!expected) return;
        const result = read(doc);
        if (result) finish(result);
      } catch {
        // The page may still be navigating. The timeout covers unreadable results.
      }
    }, 300);
    const timeout = setTimeout(() => finish(null), timeoutMs);
    document.body.append(frame);
  });
}

const giftRoleKinds = {
  perfume: 'personalScent', perfumeMini: 'personalScent', diffuser: 'homeScent', roseCandle: 'homeScent',
  roomSpray: 'homeScent', homeSachet: 'homeScent', cream: 'face', serum: 'face', cleanser: 'face', spf: 'face',
  roseBody: 'body', roseHand: 'body', roseShower: 'body', roseBath: 'body', balm: 'body',
  deodorant: 'body', aftershave: 'body', lipstick: 'cosmetics', mascara: 'cosmetics', lipCare: 'cosmetics',
  makeupPouch: 'accessory', servingTray: 'drinkware'
};

function giftRoleKind(role, criteria) {
  if (giftRoleKinds[role]) return giftRoleKinds[role];
  const term = criteria.searchTerms?.[role] || criteria.categoryNames?.[role] || '';
  if (/светильник|ламп[ауы]|закладк|держател.+книг|книг[аиу]/i.test(term)) return 'reading';
  if (/кружк|чайник|чашк|поднос|термос/i.test(term)) return 'drinkware';
  if (/плед|подушк|покрывал/i.test(term)) return 'textile';
  if (homeGiftRoles.some(key => liveCategoryPatterns[key]?.test(term))) return 'homeScent';
  if (liveCategoryPatterns.perfume.test(term) && !liveIrrelevantPatterns.perfume.test(term)) return 'personalScent';
  if (liveCategoryPatterns.spf.test(term) || /для лица|сыворотк/i.test(term)) return 'face';
  if (liveCategoryPatterns.showerCare.test(term) || liveCategoryPatterns.bodyCare.test(term)) return 'body';
  return '';
}

function giftRecipeFit(recipe, criteria, required) {
  const kinds = new Set(recipe.categories.map(role => giftRoleKind(role, criteria)));
  const explicitKinds = new Set(required.map(role => giftRoleKind(role, criteria)));
  const query = criteria.originalQuery || '';
  const forHome = /для\s+(?:дома|интерьера|комнаты)/i.test(recipe.title);
  const reads = /чита[тье]|читает|книг/i.test(query) ||
    criteria.contextual && criteria.searchTerms?.catalog5 === 'лампа настольная';
  const homeAndPerfume = kinds.has('homeScent') && kinds.has('personalScent') || forHome && kinds.has('personalScent');
  if (homeAndPerfume && !(explicitKinds.has('personalScent') && explicitKinds.has('homeScent'))) return null;
  if (kinds.has('face') && !explicitKinds.has('face') &&
      (kinds.has('homeScent') || kinds.has('reading') || kinds.has('body') && !/лиц[аоуе]|\bspf\b|солнеч|пляж/i.test(query))) return null;
  const serving = [...kinds].some(kind => ['reading', 'drinkware', 'textile'].includes(kind));
  if (reads && ['body', 'face', 'cosmetics', 'personalScent'].some(kind =>
    kinds.has(kind) && !explicitKinds.has(kind))) return null;

  const supportsReading = kinds.has('reading') ? 3 : serving ? 2 : 0;
  const setPurpose = reads ? supportsReading : 0;
  const breadth = Math.min(4, kinds.size) * 0.08;
  return setPurpose + breadth;
}

function giftMatchFit(items, giftScent, itemFits) {
  if (!giftScent) return 0;
  let matches = 0;
  let penalty = 0;
  for (const item of items) {
    if (!itemFits.has(item)) {
      const scented = isScentedProduct(item);
      const fit = matchesScent(item, giftScent) ? 1
        : !scented ? 0
        : Object.keys(scentPatterns).some(note => matchesScent(item, note)) ? -2.6 : -0.65;
      itemFits.set(item, fit);
    }
    const fit = itemFits.get(item);
    if (fit === 1) matches++;
    else penalty -= fit;
  }
  return (matches ? 2.5 + 0.35 * (matches - 1) : 0) - penalty;
}

function selectGiftSets(criteria, catalog) {
  const alternatives = [];
  let cheapestComplete = Infinity;
  const required = criteria.requiredCategories || [];
  const match = !criteria.priority || criteria.priority === 'match';
  const itemFits = new Map();
  const recipes = [...(criteria.giftSets || giftSets)];
  const containsRequired = recipe => required.every(role => recipe.categories.includes(role));
  if (required.length >= 2 && (!criteria.ai || !recipes.some(containsRequired))) {
    recipes.push({title: 'По вашему списку', categories: required});
  }
  if (required.length && (!criteria.ai || !recipes.some(recipe => containsRequired(recipe) && recipe.categories.length > required.length))) {
    for (const role of criteria.categories) {
      if (!required.includes(role) && required.length < 4) {
        recipes.push({title: 'По списку + ' + (criteria.categoryNames?.[role] || 'дополнение').toLowerCase(), categories: [...required, role]});
      }
    }
  }
  if (match) {
    const repaired = recipes.flatMap(recipe => {
      if (recipe.categories.length < 3 || giftRecipeFit(recipe, criteria, required) !== null) return [];
      return recipe.categories.filter(category => !required.includes(category)).map(drop => ({
        title: recipe.title, categories: recipe.categories.filter(category => category !== drop), repaired: true
      }));
    });
    recipes.push(...repaired);
  }
  const seen = new Set();
  for (const recipe of recipes) {
    if (!containsRequired(recipe)) continue;
    const optional = criteria.onlyRequired ? [] : (recipe.optional || []).filter(key => criteria.categories.includes(key));
    const extensions = optional.reduce((variants, role) => [...variants, ...variants.map(keys => [...keys, role])], [[]]);
    for (const extra of extensions.sort((a, b) => b.length - a.length)) {
      const categories = [...new Set([...recipe.categories, ...extra])];
      if (categories.length < 2 || categories.length > 4 || criteria.onlyRequired && categories.length > required.length) continue;
      const template = {...recipe, categories};
      const recipeFit = match ? giftRecipeFit(template, criteria, required) : 0;
      if (recipeFit === null) continue;
      const signature = categories.toSorted().join(',');
      if (seen.has(signature)) continue;
      seen.add(signature);
      const proposal = calculate({...criteria, categories}, catalog);
      if (proposal.error) {
        if (proposal.lowestTotal !== undefined) cheapestComplete = Math.min(cheapestComplete, proposal.lowestTotal);
        continue;
      }
      const groups = proposal.ranked;
      const groupFit = group => giftMatchFit(group, criteria.giftScent, itemFits);
      let eligible = groups;
      if (match && criteria.giftScent) {
        const fit = new Map(groups.map(group => [group, groupFit(group)]));
        groups.sort((a, b) => fit.get(b) - fit.get(a));
        const best = fit.get(groups[0]);
        const minimum = best >= 0 ? Math.max(0, best - 0.7) : best - 0.7;
        eligible = groups.filter(group => fit.get(group) >= minimum);
      }
      const bestFit = match ? groupFit(groups[0]) : 0;
      alternatives.push({template, fit: recipeFit + bestFit, groups: eligible});
    }
  }
  if (alternatives.length) {
    const compatible = match && criteria.giftScent
      ? alternatives.filter(row => giftMatchFit(row.groups[0], criteria.giftScent, itemFits) >= 0)
      : alternatives;
    const usable = compatible.length ? compatible : alternatives;
    const ranked = rankRecommendations(usable.map(row => row.groups[0]), criteria);
    const byGroup = new Map(usable.map(row => [row.groups[0], row]));
    if (match) ranked.sort((a, b) => byGroup.get(b).fit - byGroup.get(a).fit);
    const chosen = [];
    const titles = new Set();
    const optionalRoles = items => new Set(items.map(item => item.category).filter(role => !required.includes(role)));
    const anchor = items => items.find(item => !required.includes(item.category));
    function choose(first, allowSharedAnchor) {
      const {groups, template} = byGroup.get(first);
      if (chosen.some(offer => offer.concept === template.title)) return;
      const sufficientlyDifferent = (group, avoidReuse) => {
        const ids = new Set(group.map(productIdentity));
        const roles = optionalRoles(group);
        return chosen.every(previous => {
          const shared = previous.items.filter(item => ids.has(productIdentity(item)));
          const changes = group.length + previous.items.length - 2 * shared.length;
          const reusesOptional = shared.some(item => !required.includes(item.category));
          if (avoidReuse && reusesOptional) return false;
          if (match && roles.size >= 2 && previous.optionalRoles.size >= 2) {
            const common = [...roles].filter(role => previous.optionalRoles.has(role)).length;
            if (common >= 2 && common >= Math.max(roles.size, previous.optionalRoles.size) - 1) return false;
          }
          if (changes >= (reusesOptional ? 3 : 2)) return true;
          if (!allowSharedAnchor || group.length !== 2 || previous.items.length !== 2 || shared.length !== 1) return false;
          const signature = items => items.map(item => item.category).toSorted().join(',');
          return signature(group) !== signature(previous.items);
        });
      };
      let items;
      if (match) {
        const distinct = group => sufficientlyDifferent(group, !allowSharedAnchor);
        const usedIds = new Set(chosen.flatMap(offer => offer.items)
          .filter(item => !required.includes(item.category)).map(productIdentity));
        const freshAnchor = group => {
          const item = anchor(group);
          return !item || !usedIds.has(productIdentity(item));
        };
        items = groups.find(group => freshAnchor(group) && distinct(group)) ||
          (allowSharedAnchor ? groups.find(distinct) : undefined);
      } else {
        items = groups.slice(0, 8).find(group => sufficientlyDifferent(group, true)) ||
          groups.find(group => sufficientlyDifferent(group, false));
      }
      if (!items) return;
      const proposed = template.title.replace(/[·–—-]?\s*вариант\s*\d+\s*$/iu, '').trim();
      const generic = /^(?:атмосфера уюта|уютный вечер|нежный уход|гармония|ритуал красоты|идеальный подарок)(?:\s|$)/iu.test(proposed);
      const displayName = template.repaired || !proposed || generic || titles.has(proposed.toLowerCase())
        ? items.map(item => giftCategoryNames[item.category] || criteria.categoryNames?.[item.category] || categories[item.category])
          .filter(Boolean).map((name, index) => index ? name.toLowerCase() : name).join(' + ')
        : proposed;
      if (!displayName || titles.has(displayName.toLowerCase())) return;
      titles.add(displayName.toLowerCase());
      chosen.push({...template, items, title: displayName, concept: template.title, optionalRoles: optionalRoles(items)});
    }
    for (const allowSharedAnchor of [false, true]) {
      const candidates = [...ranked];
      while (candidates.length) {
        if (chosen.length === 4) break;
        if (match && chosen.length) {
          const used = new Set(chosen.map(offer => anchor(offer.items)?.category).filter(Boolean));
          const fit = group => byGroup.get(group).fit - (used.has(anchor(group)?.category) ? 1.2 : 0);
          candidates.sort((a, b) => fit(b) - fit(a));
        }
        const first = candidates.shift();
        choose(first, allowSharedAnchor);
      }
    }
    return {options: chosen.map(({optionalRoles, ...offer}) => offer), pools: []};
  }
  if (Number.isFinite(cheapestComplete)) {
    return {error: 'Из найденных позиций полный набор получается от ' + cash(cheapestComplete) + ' до доставки. Измените лимит в параметрах.'};
  }
  if (criteria.giftScent && !criteria.giftScentPreferred && !catalog.some(item => matchesScent(item, criteria.giftScent) && !reason(item, criteria))) {
    return {error: 'Среди найденных карточек не подтвердился аромат «' + criteria.giftScent + '». Можно указать другую ноту.'};
  }
  return {error: 'Пока не удалось собрать полный набор по этим условиям. Попробуйте уточнить запрос.'};
}

function normalizeVariant(value) {
  return value?.toLowerCase().replace(/[\s\u00a0\u202f]/g, '').trim() || '';
}

function productCheckout(doc) {
  return doc.querySelector('.product-detail-price-action-block:not(.product-detail-price-action-block--sticky)') ||
    doc.querySelector('.product-detail-price-action-block--sticky');
}

function inStoreCart(action) {
  return /в корзине|перейти в корзину/i.test(action?.textContent || '') ||
    Boolean(action?.className.includes('product-detail-cart__button--in-cart'));
}

function productPhoto(doc) {
  const images = [...doc.querySelectorAll('img[data-at-le-picture]')].filter(node => /фото \d+$/i.test(node.alt));
  const cover = images.find(node => /фото 1$/i.test(node.alt));
  return [cover, ...images, ...doc.querySelectorAll('.product-detail-gallery img, [itemprop="image"], meta[property="og:image"]')]
    .map(publicImage).find(Boolean) || '';
}

function readProductRatings(doc) {
  return {
    rating: visibleAverage(doc.querySelector('[data-at-product-reviews-rating], .rating-block__count, [itemprop="ratingValue"]')),
    ratingCount: readPublicCount(doc.querySelector('.rating-block__text')?.textContent),
    reviewCount: readPublicCount(doc.querySelector('[data-at-product-reviews-total]')?.textContent)
  };
}

const catalogFactsCache = new Map();
function catalogCardFacts(item, needed = {}, isCurrent = () => true) {
  const {photo: needsPhoto = true, rating: needsRating = false, description: needsDescription = false} = needed;
  const key = JSON.stringify([item.href, needsPhoto, needsRating, needsDescription]);
  const cached = catalogFactsCache.get(key);
  if (cached && Date.now() - cached.time < 120000) return cached.promise;
  if (catalogFactsCache.size >= 240) catalogFactsCache.delete(catalogFactsCache.keys().next().value);
  const promise = queueCatalogJob(() => {
    if (!isCurrent()) return null;
    return readPublicPage(new URL(item.href), 'Карточка ЛЭТУАЛЬ: ' + item.name, doc => {
      const photo = productPhoto(doc);
      const ratings = readProductRatings(doc);
      const description = productDescription(doc);
      return (!needsPhoto || photo) && (!needsRating || ratings.rating) && (!needsDescription || description)
        ? {photo, ...ratings, description} : null;
    }, 4200).catch(() => null);
  });
  catalogFactsCache.set(key, {time: Date.now(), promise});
  promise.then(result => { if (!result && catalogFactsCache.get(key)?.promise === promise) catalogFactsCache.delete(key); });
  return promise;
}

function productDescription(doc) {
  const description = doc.querySelector('[itemprop="description"], .product-group-description__text, .product-detail-description__text');
  return (description?.getAttribute('content') || description?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 2500);
}

function readProductCard(doc) {
  const title = doc.querySelector('h1')?.textContent.trim();
  if (!title) return null;
  const checkout = productCheckout(doc);
  if (!checkout || checkout.closest('.skeleton-loading')) return null;
  const amount = readRubleAmount(checkout.querySelector('[data-at-price].product-detail-price-action-block__price--current')?.textContent);
  const action = checkout.querySelector('button.product-detail-cart__button');
  const actionText = action?.textContent.trim() || '';
  const available = inStoreCart(action) || action && /^в корзину$/i.test(actionText) && !action.disabled && action.getAttribute('aria-disabled') !== 'true'
    ? true : /уведом|нет в наличии|сообщить/i.test(checkout.textContent) ? false : null;
  if (amount === null && available !== false) return null;

  const variants = [...doc.querySelectorAll('a[data-at-sku-list-item][href^="/product/"]')].map(node => ({
    label: node.querySelector('.product-detail-sku-volume__label')?.textContent.trim() || node.textContent.trim(),
    href: node.href,
    active: node.classList.contains('product-detail-sku-volume--active')
  }));
  const active = variants.find(variant => variant.active);
  const inferredSize = title.match(/(?:^|[, ])(\d+(?:[.,]\d+)?\s*(?:мл|шт|г))\s*$/i)?.[1] || '';
  const characteristics = [...doc.querySelectorAll('.product-group-characteristics__item')];
  const characteristic = label => characteristics.find(row => label.test(row.querySelector('.product-group-characteristics__item-name')?.textContent.trim() || ''))
    ?.querySelector('.product-group-characteristics__item-value')?.textContent.trim();
  const ingredientText = doc.querySelector('[itemprop="ingredients"], [data-at="product-ingredients"]')?.textContent.trim() ||
    characteristic(/^(состав|ингредиенты|inci)$/i) || '';
  const ingredients = ingredientText.split(/[,;\n]/).map(part => part.trim()).filter(Boolean);
  const scent = characteristic(/^ноты сердца$/i) || characteristic(/^верхние ноты$/i) || '';
  const notes = [/^верхние ноты$/i, /^ноты сердца$/i, /^базовые ноты$/i].map(characteristic).filter(Boolean).join(', ');
  return {
    amount, available, variant: active?.label || inferredSize,
    href: active?.href || doc.location.href, photo: productPhoto(doc), variants, scent, notes,
    ...readProductRatings(doc),
    ingredients: ingredients.length >= 3 && !/…|\.\.\.|и другие|и др\.|etc\./i.test(ingredientText) ? ingredients : []
  };
}

async function checkLiveItem(item, timeoutMs) {
  const url = new URL(item.href);
  const summary = await readPublicPage(url, 'Карточка ЛЭТУАЛЬ: ' + item.name, readProductCard, timeoutMs);
  const expected = normalizeVariant(item.variant);
  let detail = summary;
  const match = summary.variants.find(variant => normalizeVariant(variant.label) === expected);
  if (expected && match && !match.active) {
    const target = new URL(match.href);
    if (target.origin === url.origin && target.pathname.startsWith(url.pathname + '/sku/')) {
      detail = await readPublicPage(target, 'Вариант ЛЭТУАЛЬ: ' + match.label, readProductCard, timeoutMs);
    }
  }
  const shown = normalizeVariant(detail.variant);
  const variantMatches = expected ? expected === shown : detail.variants.length <= 1;
  return {...detail, variantMatches};
}

async function addLiveItem(item) {
  const url = new URL(item.href);
  if (url.origin !== location.origin || !url.pathname.startsWith('/product/')) return 'blocked';
  let clicked = false;
  try {
    return await readPublicPage(url, 'Корзина ЛЭТУАЛЬ: ' + item.name, doc => {
      const action = productCheckout(doc)?.querySelector('button.product-detail-cart__button');
      if (inStoreCart(action)) return clicked ? 'added' : 'already';
      if (clicked || !action) return null;
      const current = readProductCard(doc);
      if (!current) return null;
      if (current.available === false) return 'blocked';
      if (current.available !== true || !/^в корзину$/i.test(action.textContent.trim())) return null;
      if (current.amount !== item.price || (item.variant && normalizeVariant(current.variant) !== normalizeVariant(item.variant))) return 'changed';
      clicked = true;
      action.click();
      return null;
    });
  } catch {
    return clicked ? 'uncertain' : 'blocked';
  }
}

