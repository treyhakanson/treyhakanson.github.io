import { appLinks } from "../data/links";

export function AppCards() {
  return (
    <nav className="Apps" aria-label="Projects">
      {appLinks.map((app) => (
        <a key={app.href} href={app.href} className="AppCard">
          {app.image ? (
            <img className="AppCard-icon" src={app.image} alt="" />
          ) : (
            <span className="AppCard-emoji" aria-hidden="true">
              {app.emoji}
            </span>
          )}
          <span className="AppCard-text">
            <span className="AppCard-title">{app.title}</span>
            <span className="AppCard-subtitle">{app.subtitle}</span>
          </span>
        </a>
      ))}
    </nav>
  );
}
