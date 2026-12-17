const paths={
 shop:'M3 11v10h18V11M2 10l2-7h16l2 7q-2 4-5 0-3 4-5 0-3 4-5 0-3 4-5 0ZM8 21v-6h5v6M9 3l-2 7m8-7 2 7',
 food:'M3 12h18q-1 9-9 9t-9-9Zm2-1c0-6 5-7 8-5q6-1 6 5M9 18h6M17 3l-6 8M20 5l-5 6',
 water:'M12 2C9 7 5 11 5 15a7 7 0 0014 0c0-4-4-8-7-13ZM9 14q0 3 3 4',
 power:'M14 2 4 14h7l-1 8 10-13h-7Z',
 wood:'M3 14 14 3q4-1 6 3t0 5L10 21M3 14c-3 4 3 10 7 7 3-3-3-10-7-7ZM7 17l1 1m0-7 7-7m-3 12 7-7',
 med:'M3 8h18v13H3ZM8 8V4h8v4m-4 3v7m-3-3h6',
 fuel:'M4 7h13v14H4Zm2 0V3h8v4m3 3 4 4v5h-4m-9-8 5 6m0-6-5 6',
 goods:'M3 7 12 2l9 5v11l-9 4-9-4ZM3 7l9 5 9-5m-9 5v10M8 5l9 5',
 seed:'M12 22v-8Q1 14 3 5q9 0 9 9 0-10 9-11 1 10-9 11',
 people:'M9 12a4 4 0 110-8 4 4 0 010 8Zm-7 9a7 7 0 0114 0M16 5q6 3 0 7m1 3q5 1 5 6',
 build:'M4 4l16 16M10 4 5 9 2 6l5-5Zm5 12-5-5M4 21l5-5m5-7 5-6 3 3-6 5',
 map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17',
 moon:'M10 3a9 9 0 1011 11Q9 17 10 3Z',
 sun:'M12 6a6 6 0 100 12 6 6 0 000-12ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 journal:'M5 3h15v18H5a2 2 0 010-4h15M3 19V5a2 2 0 012-2m3 5h7m-7 4h5',
 gear:'M9 3h6l1 3 3 1 2 4-2 2 1 4-4 3-3-1-3 2-5-2v-4l-3-2 1-5 4-1ZM12 9a3 3 0 100 6 3 3 0 000-6Z',
 random:'M3 6h3q2 0 4 3m4 6q2 3 4 3h3m-3-3 3 3-3 3M3 18h3c5 0 7-12 12-12h3m-3-3 3 3-3 3',
 close:'M6 6l12 12M6 18 18 6',arrow:'M5 12h14m-6-6 6 6-6 6',
 shield:'M12 2 3 6q1 13 9 16 8-3 9-16Zm-4 9 3 3 5-5',
 social:'M2 12l6-5 6 5v9H3v-9m5 9v-5m4-10 4-3 6 5v13h-5m0-11h1m-1 4h1',
 check:'M4 12l5 5L20 6'
}
export function icon(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[key]+'"/></svg>'
}
