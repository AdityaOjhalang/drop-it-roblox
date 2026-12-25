// What the player holds, drawn as small things of paint, brass and steel: the charge, the brush, the saw.
const can = (dark, main, light, sign) => `<svg viewBox="0 0 60 84"><path d="M21 14a9 9 0 0 1 18 0" fill="none" stroke="#1d1a16" stroke-width="3.4"/><circle class="led" cx="30" cy="13" r="5.400" fill="#ffd23f" stroke="#1d1a16" stroke-width="2"/>
<path d="M20 16h20l3 7H17z" fill="#e0ab40" stroke="#1d1a16" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M10 72V36c0-8 5-13 12-14h16c7 1 12 6 12 14v36z" fill="${main}" stroke="#1d1a16" stroke-width="2.6" stroke-linejoin="round"/><path d="M13.500 71V37c0-6 3-10 8-11v45z" fill="${light}"/><path d="M46.500 71V37c0-6-3-10-7-11v45z" fill="${dark}"/>
<path d="M11 58h38v11H11z" fill="#ffc21a"/><path d="M15 69l6-11h7l-6 11zM29 69l6-11h7l-6 11zM43 69l6-11v11z" fill="#17140f"/>
<rect x="16" y="33" width="28" height="21" rx="2" fill="#fbf3dc" stroke="#1d1a16" stroke-width="2"/>${sign}
<rect x="8" y="70" width="44" height="8" rx="2.500" fill="#e0ab40" stroke="#1d1a16" stroke-width="2.4"/></svg>`;
export const TOOLS = {
  cut: can('#9d1f10', '#d63420', '#f0705a', '<path d="M21 43.500h18M26 39.500l4-3.500 4 3.500M26 47.500l4 3.500 4-3.500" fill="none" stroke="#c42a18" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>'),
  push: can('#143f92', '#2566d8', '#6c9cf2', '<path d="M21 43.500h16M31 37.500l7 6-7 6" fill="none" stroke="#1c56bd" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  brush: '<svg viewBox="0 0 60 84"><path d="M34 40L50 6a5 5 0 0 1 8 4L42 44z" fill="#b5702c" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M39 33L52 8" stroke="#e2a55c" stroke-width="2.400"/><path d="M27 38l19 9-6 13-19-9z" fill="#c9d0d4" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M21 51l19 9c-2 9-12 18-34 20 8-7 8-18 15-29z" fill="#ffd23f" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M22 62l-7 13M30 65l-9 11" stroke="#c08a10" stroke-width="2"/></svg>',
  saw: '<svg viewBox="0 0 60 84"><path d="M34 30h16a7 7 0 0 1 7 7v16H34z" fill="#e2751b" stroke="#1d1a16" stroke-width="2.600"/><path d="M41 23h12v8H41z" fill="#23262a"/><circle cx="25" cy="52" r="21" fill="#c9d0d4" stroke="#1d1a16" stroke-width="2.600" stroke-dasharray="5 2.200"/><circle cx="25" cy="52" r="5" fill="#d9a441" stroke="#1d1a16" stroke-width="2"/><path d="M4 50a21 21 0 0 1 42 0z" fill="#f08a2e" stroke="#1d1a16" stroke-width="2.600"/></svg>',
};
