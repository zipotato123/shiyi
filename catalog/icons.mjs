const shapes={
 search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 star:'M12 2l3 6.4 7 1-5 5 .9 7-5.9-3.3-6 3.3 1-7-5-5 7-1Z',
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 all:'M6 3h12v18l-6-4-6 4z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 swap:'M3 7h17l-4-4M21 17H4l4 4',settings:'M4 7h4m4 0h8M4 17h8m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 sidebar:'M3 4h18v16H3z M9 4v16',plus:'M12 5v14M5 12h14',share:'M12 15V3M7 8l5-5 5 5M4 13v7h16v-7',
 filter:'M3 6h18M6 12h12M9 18h6',sort:'M8 4v16l-4-4M16 20V4l4 4',
 right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',close:'M6 6l12 12M6 18 18 6',
 folder:'M2 6a2 2 0 0 1 2-2h6l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z',
 trash:'M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',
 link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 open:'M14 3h7v7M21 3 10 14M10 5H4v15h15v-6',
 spark:'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9M19 2v6M16 5h6',
 cube:'M12 2l10 5.5v10L12 23 2 17.5v-10zM2 7.5 12 13l10-5.5M12 13v10',
 pen:'M3 21l2-7L16 3l5 5-11 11zM13 6l5 5M5 14l5 5',
 code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 4l-4 16',
 file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',
 pc:'M2 4h20v13H2zM12 17v4M7 21h10',tag:'M3 3h9l10 10-9 9L3 12zM8 8h.1',
 check:'M4 12l5 5L20 6',upload:'M12 15V3M7 8l5-5 5 5M4 16v5h16v-5'
}
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+(shapes[k]||shapes.folder)+'"/></svg>'
export const logo='<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#6159dc"/><path stroke="none" fill="white" d="M5 13 21 5l6 4-16 8zM5 20l16-8 6 4-16 8zM13 25l8-4 5 2-8 4z"/></svg>'
export function icons(){
 document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i))
 document.querySelector('.logo').innerHTML=logo
}
