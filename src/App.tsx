import { AppCards } from "./components/AppCards";
import { Contact } from "./components/Contact";

export function App() {
  return (
    <>
      <main className="Home">
        <section className="Home-fox">
          <div className="FoxFallback" aria-hidden="true">
            🦊
          </div>
        </section>
        <section className="Home-info">
          <Contact />
          <AppCards />
        </section>
      </main>
      <div className="Footer" />
    </>
  );
}
