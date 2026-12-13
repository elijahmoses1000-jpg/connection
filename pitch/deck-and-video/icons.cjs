const React = require('react'); const { renderToStaticMarkup } = require('react-dom/server');
const P = require('@phosphor-icons/react');
const names = ['Church','Armchair','HandsPraying','Gift','IdentificationCard','Table','PhoneCall','CheckSquare','QrCode','Sparkle','ArrowsClockwise','UsersThree','ChartLineUp','MapPin','TrendDown','Warning','UserCircle','Plug','Handshake','Storefront','Flask','ChatsCircle','ShieldCheck','HandHeart','Lightning','Seedling','CalendarCheck','WhatsappLogo','Globe','Translate','Buildings','Timer','UserFocus','Plant','Stack','ArrowRight','ChalkboardTeacher','MagnifyingGlass','Microphone','Brain','FileArrowUp','UserPlus','GameController','Trophy','DownloadSimple'];
const out = {};
for (const n of names) { const C = P[n] || P[n + 'Icon']; if (!C) { console.error('missing', n); continue; } out[n] = renderToStaticMarkup(React.createElement(C, { size: 64, weight: 'bold', color: 'currentColor' })); }
require('fs').writeFileSync(require('path').join(__dirname, 'icons.json'), JSON.stringify(out));
console.log(Object.keys(out).length);
