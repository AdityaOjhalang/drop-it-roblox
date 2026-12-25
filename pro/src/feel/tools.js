// What the player holds, drawn as small things of paint, brass and steel: the charge, the brush, the saw.
const can = (dark, main, light, horn = '') => `<svg viewBox="0 0 60 84"><path d="M30 12C30 2 44 0 48 8" fill="none" stroke="#1d1a16" stroke-width="7" stroke-linecap="round"/><path d="M30 12C30 2 44 0 48 8" fill="none" stroke="#ff9a2e" stroke-width="3.4" stroke-linecap="round"/>
<path d="M22 12h16v8H22z" fill="#d9a441" stroke="#1d1a16" stroke-width="2.4"/>${horn}
<rect x="11" y="19" width="38" height="58" rx="8" fill="${main}" stroke="#1d1a16" stroke-width="2.6"/><path d="M14 27a6 6 0 0 1 6-6h3v54h-3a6 6 0 0 1-6-6z" fill="${light}"/><path d="M46 27a6 6 0 0 0-5-6h-3v54h3a6 6 0 0 0 5-6z" fill="${dark}"/>
<path d="M11 32h38v7H11zM11 58h38v7H11z" fill="#1d1a16"/><path d="M12 43h36v11H12z" fill="#f3ead2"/><path d="M17 46h26M17 50.500h18" stroke="#8b7b5a" stroke-width="1.8"/><path d="M15 33.500h9M15 59.500h9" stroke="#6b655c" stroke-width="1.6"/>
<circle class="led" cx="30" cy="13" r="4.600" fill="#ffd23f" stroke="#1d1a16" stroke-width="2"/></svg>`;
export const TOOLS = {
  cut: can('#9d1f10', '#d63420', '#f0705a'),
  push: can('#143f92', '#2566d8', '#6c9cf2', '<path d="M49 36l9-7v38l-9-7z" fill="#d9a441" stroke="#1d1a16" stroke-width="2.4" stroke-linejoin="round"/>'),
  brush: '<svg viewBox="0 0 60 84"><path d="M34 40L50 6a5 5 0 0 1 8 4L42 44z" fill="#b5702c" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M39 33L52 8" stroke="#e2a55c" stroke-width="2.400"/><path d="M27 38l19 9-6 13-19-9z" fill="#c9d0d4" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M21 51l19 9c-2 9-12 18-34 20 8-7 8-18 15-29z" fill="#ffd23f" stroke="#1d1a16" stroke-width="2.600" stroke-linejoin="round"/><path d="M22 62l-7 13M30 65l-9 11" stroke="#c08a10" stroke-width="2"/></svg>',
  saw: '<svg viewBox="0 0 60 84"><path d="M34 30h16a7 7 0 0 1 7 7v16H34z" fill="#e2751b" stroke="#1d1a16" stroke-width="2.600"/><path d="M41 23h12v8H41z" fill="#23262a"/><circle cx="25" cy="52" r="21" fill="#c9d0d4" stroke="#1d1a16" stroke-width="2.600" stroke-dasharray="5 2.200"/><circle cx="25" cy="52" r="5" fill="#d9a441" stroke="#1d1a16" stroke-width="2"/><path d="M4 50a21 21 0 0 1 42 0z" fill="#f08a2e" stroke="#1d1a16" stroke-width="2.600"/></svg>',
};
