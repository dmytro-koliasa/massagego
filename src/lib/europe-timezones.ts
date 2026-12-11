/**
 * Unique IANA zones for the European continent (not EU-only).
 * Capitals / representative cities — not every municipality.
 */

export type EuropeTimeZone = {
  id: string;
  /** English search aliases (city / country / region). */
  aliasesEn: string[];
  /** Ukrainian search aliases. */
  aliasesUk: string[];
};

export const EUROPE_TIME_ZONES: readonly EuropeTimeZone[] = [
  {
    id: "Atlantic/Reykjavik",
    aliasesEn: ["Reykjavik", "Iceland"],
    aliasesUk: ["Рейк'явік", "Ісландія"],
  },
  {
    id: "Atlantic/Faroe",
    aliasesEn: ["Tórshavn", "Torshavn", "Faroe", "Faroe Islands"],
    aliasesUk: ["Торсгавн", "Фарери", "Фарерські острови"],
  },
  {
    id: "Arctic/Longyearbyen",
    aliasesEn: ["Longyearbyen", "Svalbard"],
    aliasesUk: ["Лонгйїр", "Шпіцберген", "Свальбард"],
  },
  {
    id: "Europe/Dublin",
    aliasesEn: ["Dublin", "Ireland"],
    aliasesUk: ["Дублін", "Ірландія"],
  },
  {
    id: "Europe/London",
    aliasesEn: ["London", "United Kingdom", "UK", "England", "Scotland", "Wales"],
    aliasesUk: ["Лондон", "Велика Британія", "Англія", "Шотландія", "Уельс"],
  },
  {
    id: "Europe/Isle_of_Man",
    aliasesEn: ["Douglas", "Isle of Man"],
    aliasesUk: ["Дуглас", "Острів Мен"],
  },
  {
    id: "Europe/Guernsey",
    aliasesEn: ["Saint Peter Port", "Guernsey"],
    aliasesUk: ["Сент-Пітер-Порт", "Гернсі"],
  },
  {
    id: "Europe/Jersey",
    aliasesEn: ["Saint Helier", "Jersey"],
    aliasesUk: ["Сент-Гелієр", "Джерсі"],
  },
  {
    id: "Europe/Lisbon",
    aliasesEn: ["Lisbon", "Portugal"],
    aliasesUk: ["Лісабон", "Португалія"],
  },
  {
    id: "Europe/Madrid",
    aliasesEn: ["Madrid", "Spain"],
    aliasesUk: ["Мадрид", "Іспанія"],
  },
  {
    id: "Europe/Gibraltar",
    aliasesEn: ["Gibraltar"],
    aliasesUk: ["Гібралтар"],
  },
  {
    id: "Europe/Andorra",
    aliasesEn: ["Andorra la Vella", "Andorra"],
    aliasesUk: ["Андорра-ла-Велья", "Андорра"],
  },
  {
    id: "Europe/Paris",
    aliasesEn: ["Paris", "France"],
    aliasesUk: ["Париж", "Франція"],
  },
  {
    id: "Europe/Brussels",
    aliasesEn: ["Brussels", "Belgium"],
    aliasesUk: ["Брюссель", "Бельгія"],
  },
  {
    id: "Europe/Amsterdam",
    aliasesEn: ["Amsterdam", "Netherlands", "Holland"],
    aliasesUk: ["Амстердам", "Нідерланди", "Голландія"],
  },
  {
    id: "Europe/Luxembourg",
    aliasesEn: ["Luxembourg"],
    aliasesUk: ["Люксембург"],
  },
  {
    id: "Europe/Monaco",
    aliasesEn: ["Monaco"],
    aliasesUk: ["Монако"],
  },
  {
    id: "Europe/Berlin",
    aliasesEn: ["Berlin", "Germany"],
    aliasesUk: ["Берлін", "Німеччина"],
  },
  {
    id: "Europe/Zurich",
    aliasesEn: ["Zurich", "Switzerland"],
    aliasesUk: ["Цюрих", "Швейцарія"],
  },
  {
    id: "Europe/Vaduz",
    aliasesEn: ["Vaduz", "Liechtenstein"],
    aliasesUk: ["Вадуц", "Ліхтенштейн"],
  },
  {
    id: "Europe/Vienna",
    aliasesEn: ["Vienna", "Austria"],
    aliasesUk: ["Відень", "Австрія"],
  },
  {
    id: "Europe/Rome",
    aliasesEn: ["Rome", "Italy"],
    aliasesUk: ["Рим", "Італія"],
  },
  {
    id: "Europe/Vatican",
    aliasesEn: ["Vatican", "Vatican City"],
    aliasesUk: ["Ватикан"],
  },
  {
    id: "Europe/San_Marino",
    aliasesEn: ["San Marino"],
    aliasesUk: ["Сан-Марино"],
  },
  {
    id: "Europe/Malta",
    aliasesEn: ["Valletta", "Malta"],
    aliasesUk: ["Валетта", "Мальта"],
  },
  {
    id: "Europe/Copenhagen",
    aliasesEn: ["Copenhagen", "Denmark"],
    aliasesUk: ["Копенгаген", "Данія"],
  },
  {
    id: "Europe/Oslo",
    aliasesEn: ["Oslo", "Norway"],
    aliasesUk: ["Осло", "Норвегія"],
  },
  {
    id: "Europe/Stockholm",
    aliasesEn: ["Stockholm", "Sweden"],
    aliasesUk: ["Стокгольм", "Швеція"],
  },
  {
    id: "Europe/Helsinki",
    aliasesEn: ["Helsinki", "Finland"],
    aliasesUk: ["Гельсінкі", "Фінляндія"],
  },
  {
    id: "Europe/Mariehamn",
    aliasesEn: ["Mariehamn", "Åland", "Aland"],
    aliasesUk: ["Марієгамн", "Аландські острови"],
  },
  {
    id: "Europe/Tallinn",
    aliasesEn: ["Tallinn", "Estonia"],
    aliasesUk: ["Таллінн", "Естонія"],
  },
  {
    id: "Europe/Riga",
    aliasesEn: ["Riga", "Latvia"],
    aliasesUk: ["Рига", "Латвія"],
  },
  {
    id: "Europe/Vilnius",
    aliasesEn: ["Vilnius", "Lithuania"],
    aliasesUk: ["Вільнюс", "Литва"],
  },
  {
    id: "Europe/Warsaw",
    aliasesEn: ["Warsaw", "Poland"],
    aliasesUk: ["Варшава", "Польща"],
  },
  {
    id: "Europe/Prague",
    aliasesEn: ["Prague", "Czechia", "Czech Republic"],
    aliasesUk: ["Прага", "Чехія"],
  },
  {
    id: "Europe/Bratislava",
    aliasesEn: ["Bratislava", "Slovakia"],
    aliasesUk: ["Братислава", "Словаччина"],
  },
  {
    id: "Europe/Budapest",
    aliasesEn: ["Budapest", "Hungary"],
    aliasesUk: ["Будапешт", "Угорщина"],
  },
  {
    id: "Europe/Ljubljana",
    aliasesEn: ["Ljubljana", "Slovenia"],
    aliasesUk: ["Любляна", "Словенія"],
  },
  {
    id: "Europe/Zagreb",
    aliasesEn: ["Zagreb", "Croatia"],
    aliasesUk: ["Загреб", "Хорватія"],
  },
  {
    id: "Europe/Sarajevo",
    aliasesEn: ["Sarajevo", "Bosnia", "Bosnia and Herzegovina"],
    aliasesUk: ["Сараєво", "Боснія", "Боснія і Герцеговина"],
  },
  {
    id: "Europe/Belgrade",
    aliasesEn: ["Belgrade", "Serbia"],
    aliasesUk: ["Белград", "Сербія"],
  },
  {
    id: "Europe/Podgorica",
    aliasesEn: ["Podgorica", "Montenegro"],
    aliasesUk: ["Подгориця", "Чорногорія"],
  },
  {
    id: "Europe/Tirane",
    aliasesEn: ["Tirana", "Albania"],
    aliasesUk: ["Тирана", "Албанія"],
  },
  {
    id: "Europe/Skopje",
    aliasesEn: ["Skopje", "North Macedonia", "Macedonia"],
    aliasesUk: ["Скоп'є", "Північна Македонія", "Македонія"],
  },
  {
    id: "Europe/Athens",
    aliasesEn: ["Athens", "Greece"],
    aliasesUk: ["Афіни", "Греція"],
  },
  {
    id: "Europe/Sofia",
    aliasesEn: ["Sofia", "Bulgaria"],
    aliasesUk: ["Софія", "Болгарія"],
  },
  {
    id: "Europe/Bucharest",
    aliasesEn: ["Bucharest", "Romania"],
    aliasesUk: ["Бухарест", "Румунія"],
  },
  {
    id: "Europe/Chisinau",
    aliasesEn: ["Chișinău", "Chisinau", "Moldova"],
    aliasesUk: ["Кишинів", "Молдова"],
  },
  {
    id: "Europe/Kyiv",
    aliasesEn: ["Kyiv", "Kiev", "Ukraine"],
    aliasesUk: ["Київ", "Україна"],
  },
  {
    id: "Europe/Simferopol",
    aliasesEn: ["Simferopol", "Crimea"],
    aliasesUk: ["Сімферополь", "Крим"],
  },
  {
    id: "Europe/Minsk",
    aliasesEn: ["Minsk", "Belarus"],
    aliasesUk: ["Мінськ", "Білорусь"],
  },
  {
    id: "Europe/Kaliningrad",
    aliasesEn: ["Kaliningrad"],
    aliasesUk: ["Калінінград"],
  },
  {
    id: "Europe/Moscow",
    aliasesEn: ["Moscow", "Russia"],
    aliasesUk: ["Москва", "Росія"],
  },
  {
    id: "Europe/Volgograd",
    aliasesEn: ["Volgograd"],
    aliasesUk: ["Волгоград"],
  },
  {
    id: "Europe/Samara",
    aliasesEn: ["Samara"],
    aliasesUk: ["Самара"],
  },
  {
    id: "Europe/Istanbul",
    aliasesEn: ["Istanbul", "Turkey", "Türkiye"],
    aliasesUk: ["Стамбул", "Туреччина"],
  },
] as const;

function normalizeQuery(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

/** Filter the European zone catalog by free-text query (IANA id or aliases). */
export function filterEuropeTimeZones(
  query: string,
  locale: "en" | "uk" = "en",
  limit = 12,
): EuropeTimeZone[] {
  const q = normalizeQuery(query);
  if (q.length < 1) return [];

  const scored: { zone: EuropeTimeZone; score: number }[] = [];

  for (const zone of EUROPE_TIME_ZONES) {
    const idNorm = normalizeQuery(zone.id);
    const cityPart = normalizeQuery(zone.id.split("/").pop() ?? "");
    const aliases = locale === "uk" ? zone.aliasesUk : zone.aliasesEn;
    const otherAliases = locale === "uk" ? zone.aliasesEn : zone.aliasesUk;
    const haystack = [idNorm, cityPart, ...aliases, ...otherAliases].map(
      normalizeQuery,
    );

    let score = 0;
    if (idNorm === q || cityPart === q) score = 100;
    else if (idNorm.startsWith(q) || cityPart.startsWith(q)) score = 80;
    else if (haystack.some((h) => h === q)) score = 70;
    else if (haystack.some((h) => h.startsWith(q))) score = 50;
    else if (haystack.some((h) => h.includes(q))) score = 30;
    else if (idNorm.includes(q)) score = 20;

    if (score > 0) scored.push({ zone, score });
  }

  return scored
    .toSorted((a, b) => b.score - a.score || a.zone.id.localeCompare(b.zone.id))
    .slice(0, limit)
    .map((entry) => entry.zone);
}
