import { profile, socialLinks } from "../data/links";
import { Icon } from "./Icons";

export function Contact() {
  return (
    <header className="Contact">
      <h1 className="Contact-name">{profile.name}</h1>
      <p className="Contact-title">{profile.title}</p>
      <ul className="Contact-links">
        {socialLinks.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              aria-label={link.label}
              title={link.label}
            >
              <Icon name={link.icon} />
            </a>
          </li>
        ))}
      </ul>
    </header>
  );
}
