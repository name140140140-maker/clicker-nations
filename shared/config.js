/* Єдине місце для цін, доходу, лімітів і мережевих обмежень (клієнт і сервер читають цей самий файл).
   Не дублюй ці числа в інших модулях. */

export const CFG = Object.freeze({
  /* Ціна захоплення однієї клітинки */
  price: Object.freeze({ free: 5, mountain: 15, enemy: 20, city: 100 }),

  /* Коротка гра (проти 3 ботів, без клікера) */
  short: Object.freeze({
    start: 150,      // стартовий Power
    base: 8,         // дохід, Power/с
    perCell: 0.06,   // + за кожну клітинку, Power/с
    perCity: 3,      // + за кожне місто, Power/с
    win: 0.35,       // частка суші для перемоги
    time: 300,       // ліміт часу, с (до 10 хв)
    cities: 30,      // скільки найбільших країн отримують місто
    bots: 3,
    startCells: 12,  // стартова територія
    botStep: 0.12,   // як часто боти роблять крок, с
    botThink: Object.freeze([3, 6]), // вибір нової цілі раз на 3–6 с
  }),

  /* Режим «Світ»: спільна карта на сервері, Power дає лише клікер */
  world: Object.freeze({
    worldId: 'main',          // ідентифікатор світу (для сезонів: новий world_id)
    mapId: 'world',
    cities: 30,
    startCells: 12,
    minStartCells: 6,
    startPower: 50,
    chunk: Object.freeze({ w: 40, h: 32 }),  // розмір чанка (клітинок)
    maxCellsPerCommand: 48,
    pollMs: 2500,             // опитування стану
    logKeepMs: 15 * 60_000,   // скільки зберігаємо дельти
    logLimit: 400,
    /* Ліміти швидкості на гравця (у межах одного інстансу функції) */
    rate: Object.freeze({
      state: [3, 1000],       // [кількість, вікно мс]
      click: [1, 700],
      capture: [8, 1000],
      join: [2, 10_000],
    }),
    clicker: Object.freeze({
      tolerance: 3,           // запас на розбіжність годинників
      maxPerSync: 80,
      /* Рівень залежить від загальної кількості тапів. tap — Power за тап, emax — запас енергії, regen — відновлення/с */
      levels: Object.freeze([
        { at: 0, tap: 1, emax: 100, regen: 2.0 },
        { at: 150, tap: 2, emax: 110, regen: 2.2 },
        { at: 500, tap: 3, emax: 120, regen: 2.4 },
        { at: 1400, tap: 4, emax: 130, regen: 2.7 },
        { at: 3200, tap: 5, emax: 140, regen: 3.0 },
        { at: 7000, tap: 6, emax: 150, regen: 3.3 },
        { at: 14000, tap: 8, emax: 160, regen: 3.6 },
        { at: 28000, tap: 10, emax: 170, regen: 4.0 },
        { at: 55000, tap: 12, emax: 180, regen: 4.5 },
        { at: 100000, tap: 15, emax: 200, regen: 5.0 },
      ]),
    }),
  }),

  /* Профіль і таблиця лідерів */
  nickMax: 12,
  /* Короткі партії: сервер приймає результат лише з квитком і правдоподібним часом */
  gameTicket: Object.freeze({ minSeconds: 20, maxSeconds: 900, startRate: [1, 4000] }),
  languages: Object.freeze(['uk', 'ru', 'en']),
});
