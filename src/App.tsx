import { AppCards } from "./components/AppCards";
import { Contact } from "./components/Contact";
import { FoxStage } from "./components/FoxStage";

export function App() {
  return (
    <>
      <main className="Home">
        <section className="Home-fox">
          <FoxStage />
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
