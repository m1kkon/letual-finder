  const giftStyles = {
    quiet: {label: 'Светлый минимализм', color: '#f2e4d5', request: /минимали|лаконич|нейтральн|бежев|спокойн|молочн/i,
      product: /бежев|бел[а-я]*|кремов|айвори|ivory|white|beige/i},
    floral: {label: 'Цветочный', color: '#efdcf4', request: /весенн|цветочн|ботанич|розов|роза|розы|пион|букет/i,
      product: /ботанич|цветочн|розов|роз[аы]|pink|flower|floral/i},
    modern: {label: 'Графичный', color: '#dce6fa', request: /графич|геометр|контрастн|кобальт|современн|син[а-я]* цвет/i,
      product: /графич|полоск|клетк|син[а-я]*|голуб|cobalt|blue/i},
    craft: {label: 'Тёплый крафт', color: '#eae4d4', request: /крафт|натуральн|эко[ -]?стил|природн|землист|лесн|деревян/i,
      product: /крафт|натуральн|деревян|коричнев|kraft|natural/i},
    festive: {label: 'Яркий праздник', color: '#f9ded7', request: /ярк[а-я]*|день рождения|на юбилей|конфетти|праздничн/i,
      product: /ярк|праздничн|конфетти|коралл|оранж|coral|party/i},
    evening: {label: 'Вечерняя классика', color: '#e4e2f0', request: /вечерн|премиум|премиальн|элегант|люкс|бархат|золот[а-я]*|торжествен/i,
      product: /т[её]мно-син|ч[её]рн|золот|бархат|navy|black|gold/i},
    spa: {label: 'Мягкое спа', color: '#e0e9d8', request: /спа|релакс|отдых|уход за собой|шалфей|сейдж/i,
      product: /зел[её]н|шалфей|мятн|sage|green|mint/i},
    playful: {label: 'Игра цвета', color: '#e8dff6', request: /необычн|вес[её]л|игрив|цветн|лавандов|лилов|желт|жёлт/i,
      product: /лилов|лавандов|фиолет|ж[её]лт|lavender|yellow|purple/i}
  };

  function giftTone(query) {
    const forHer = /(?:^|[^\p{L}])(?:(?:для|подарок|и)\s+(?:не[её]|мамы|девушки|жены|сестры|подруги|бабушки|дочери|женщины|девочки|ей)|маме|девушке|жене|сестре|подруге|бабушке|дочке|дочери|женщине|девочке|любимой)(?=$|[^\p{L}])/iu.test(query);
    const forHim = /(?:^|[^\p{L}])(?:(?:для|подарок|и)\s+(?:него|папы|парня|мужа|брата|друга|дедушки|сына|мужчины|мальчика|ему)|под\s+(?:парня|мужчину)|папе|парню|мужу|брату|другу|дедушке|сыну|мужчине|мальчику|любимому)(?=$|[^\p{L}])/iu.test(query);
    if (forHer && forHim) return 'neutral';
    if (forHer || forHim) return forHer ? 'her' : 'him';
    const pronoun = query.match(/(?:^|[^\p{L}])(она|он)(?=\s+(?:любит|предпочитает|пользуется|носит|увлекается|ценит))/iu)?.[1];
    return pronoun?.toLowerCase() === 'она' ? 'her' : pronoun ? 'him' : 'neutral';
  }

  function giftStyleFromQuery(query, modelStyle) {
    const positive = query.replace(/(?:^|\s)(?:не|без)\s+[^,.;]+/gi, ' ');
    const wrapping = [...positive.matchAll(/(?:^|[^\p{L}])(?:[\p{L}-]+\s+)?(?:оформлени\p{L}*|упаковк\p{L}*|коробк\p{L}*|бокс\p{L}*|цвет[ае]?|стиле)(?!\p{L})(?:\s+(?:(?:в(?:\s+стиле)?|с)\s+)?[\p{L}-]+)?/giu)].join(' ');
    if (/(?:^|[^\p{L}])(?:син(?:ий|яя|ее|ие|юю|ей|ем|им|его|их|ими|ему|ю)|кобальт\p{L}*|голуб\p{L}*)(?=$|[^\p{L}])/iu.test(wrapping)) return 'modern';
    const explicit = Object.keys(giftStyles).find(key => giftStyles[key].request.test(wrapping));
    if (explicit) return explicit;
    const tone = giftTone(query);
    if (tone === 'him') return 'modern';
    if (tone === 'her') return 'floral';
    if (Object.hasOwn(giftStyles, modelStyle)) return modelStyle;
    return Object.keys(giftStyles).find(key => giftStyles[key].request.test(positive)) || 'quiet';
  }

  function giftStyleMatches(item, style) {
    const pattern = giftStyles[style]?.product;
    return Boolean(pattern?.test([item.name, item.variant].filter(Boolean).join(' ')));
  }

  function setGiftRevealArt(control, style) {
    const art = giftStylesArt[style] || giftStylesArt.quiet;
    if (art) control.style.setProperty('--gift-box-image', 'url("' + art + '")');
    control.style.setProperty('--gift-stage-color', (giftStyles[style] || giftStyles.quiet).color);
  }

  function renderGiftStyles(initial, onSelect) {
    let selected = Object.hasOwn(giftStyles, initial) ? initial : 'quiet';
    const panel = element('details', undefined, 'gift-styles');
    const summary = element('summary');
    const cards = element('div', undefined, 'gift-style-grid');
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', 'Стиль оформления');
    const controls = new Map();

    function update() {
      const style = giftStyles[selected];
      const art = giftStylesArt[selected];
      const title = element('span', undefined, 'gift-style-summary');
      title.append(element('strong', 'Стиль оформления'), element('span', style.label));
      summary.replaceChildren();
      if (art) summary.append(illustration(art, 'gift-style-thumb'));
      summary.append(title);
      for (const [key, control] of controls) control.setAttribute('aria-pressed', String(key === selected));
    }

    for (const [key, style] of Object.entries(giftStyles)) {
      const control = button(style.label, () => {
        selected = key;
        update();
        onSelect(key);
      }, 'gift-style-card');
      const art = giftStylesArt[key];
      if (art) control.prepend(illustration(art, 'gift-style-photo'));
      cards.append(control);
      controls.set(key, control);
    }
    panel.append(summary, element('p', 'Идеи оформления. Товары и упаковку выбирают из каталога.', 'gift-style-caption'), cards);
    update();
    return panel;
  }
