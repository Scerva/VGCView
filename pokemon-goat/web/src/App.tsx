import { BrowserRouter, Routes, Route, NavLink, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useData } from "./hooks/useData";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
import { Home } from "./pages/Home";
import { SearchBar } from "./components/SearchBar";
import { Leaderboard } from "./pages/Leaderboard";
import { Timeline } from "./pages/Timeline";
import { SpeciesPage } from "./pages/SpeciesPage";
import { EraExplorer } from "./pages/EraExplorer";
import { Methodology } from "./pages/Methodology";
import { TournamentPage } from "./pages/TournamentPage";

function AppInner() {
  const { career, seasons, eras, meta, loading, error } = useData();

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ color: "var(--text2)" }}>Loading…</span>
      </div>
    );
  }
  if (error) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ color: "var(--red)" }}>Error: {error}</span>
      </div>
    );
  }

  const links: { label: string; to: string; end: boolean }[] = [
    { label: "Home",         to: "/",             end: true  },
    { label: "Leaderboard",  to: "/leaderboard",  end: false },
    { label: "Timeline",     to: "/timeline",     end: false },
    { label: "Era Explorer", to: "/era",          end: false },
    { label: "Methodology",  to: "/methodology",  end: false },
  ];

  return (
    <div className="site-wrapper">
      <header className="site-header">
        <div className="site-header-inner">
          <NavLink to="/" className="site-logo">
            Poké<span>GOAT</span>
          </NavLink>
          <nav className="site-nav">
            {links.map(({ label, to, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <SearchBar species={career.map(c => c.species)} />
          {meta.synthetic && (
            <span className="badge badge-yellow">SYNTHETIC DATA</span>
          )}
        </div>
      </header>

      <ScrollToTop />
      <main className="site-main">
        <Routes>
          <Route path="/"              element={<Home />} />
          <Route path="/leaderboard"   element={<Leaderboard career={career} seasons={seasons} />} />
          <Route path="/timeline"      element={<Timeline seasons={seasons} career={career} />} />
          <Route path="/species/:slug" element={<SpeciesPage seasons={seasons} career={career} />} />
          <Route path="/era"           element={<EraExplorer eras={eras} seasons={seasons} />} />
          <Route path="/era/:era"      element={<EraExplorer eras={eras} seasons={seasons} />} />
          <Route path="/methodology"   element={<Methodology meta={meta} eras={eras} />} />
          <Route path="/tournament/:id" element={<TournamentPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppInner />
    </BrowserRouter>
  );
}
