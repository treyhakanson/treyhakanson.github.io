import { AppCards } from "./components/AppCards";
import { Contact } from "./components/Contact";

export function App() {
  return (
    <>
      <main className="Page">
        <p className="Page-fox" aria-hidden="true">
          🦊
        </p>
        <Contact />
        <AppCards />
      </main>
      <div className="Footer" />
    </>
  );
}
