import home from '../assets/icons/home.svg';
import users from '../assets/icons/users.svg';
import userplus from '../assets/icons/userplus.svg';
import user from '../assets/icons/user.svg';
import pin14 from '../assets/icons/pin-14.svg';
import pin18 from '../assets/icons/pin-18.svg';
import pin22 from '../assets/icons/pin-22.svg';
import chevLeft from '../assets/icons/chev-left.svg';
import check from '../assets/icons/check.svg';
import clock from '../assets/icons/clock.svg';
import dollar from '../assets/icons/dollar.svg';
import users18 from '../assets/icons/users-18.svg';
import flag from '../assets/icons/flag.svg';
import repeat from '../assets/icons/repeat.svg';
import search from '../assets/icons/search.svg';

// Icons exported from the Figma file. `box` is the icon frame size in the design; the SVG
// itself keeps its own intrinsic size and is centered inside that frame.
const ICONS = {
  home: { src: home, box: 20 },
  users: { src: users, box: 20 },
  userplus: { src: userplus, box: 20 },
  user: { src: user, box: 20 },
  'pin-14': { src: pin14, box: 14 },
  'pin-18': { src: pin18, box: 18 },
  'pin-22': { src: pin22, box: 22 },
  'chev-left': { src: chevLeft, box: 16 },
  check: { src: check, box: 14 },
  clock: { src: clock, box: 18 },
  dollar: { src: dollar, box: 18 },
  'users-18': { src: users18, box: 18 },
  flag: { src: flag, box: 14 },
  repeat: { src: repeat, box: 18 },
  search: { src: search, box: 18 },
};

/**
 * Decorative icon. By default it renders the SVG with the colors it has in the design.
 * Pass `tint` to recolor it with the current text color (used for the sidebar's active state).
 */
export default function Icon({ name, tint = false, className = '' }) {
  const icon = ICONS[name];
  if (!icon) return null;
  const frame = { width: icon.box, height: icon.box };
  if (tint) {
    const mask = `url("${icon.src}") center / auto no-repeat`;
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 bg-current ${className}`}
        style={{ ...frame, mask, WebkitMask: mask }}
      />
    );
  }
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center ${className}`} style={frame}>
      <img src={icon.src} alt="" />
    </span>
  );
}
