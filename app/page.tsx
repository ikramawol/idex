"use client";

import { useEffect } from "react";

export default function Home() {
  useEffect(() => {
    import("@/lib/ikru").then((m) => m.start());
  }, []);

  return (
    <>
      <div className="app" id="app">
        <aside className="side" id="side"></aside>
        <div className="main">
          <div className="top">
            <div className="sr">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input id="q" type="search" placeholder="Search projects, tasks, ideas and docs" aria-label="Search" autoComplete="off" />
              <div className="dd" id="sd"></div>
            </div>
            <div className="sp"></div>
            <div className="tw">
              <button className="b p" data-a="menu" data-m="nm">+ New</button>
              <div className="dd" id="nm">
                <button data-a="newp">Project</button>
                <button data-a="newt">Task</button>
                <button data-a="newi">Idea</button>
                <button data-a="newd">Doc</button>
              </div>
            </div>
            <button className="b i" id="tm" data-a="tmode" aria-label="Toggle theme"></button>
            <div className="tw">
              <button className="b i" data-a="menu" data-m="nt" aria-label="Notifications">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />
                </svg>
              </button>
              <span className="badge" id="bd" hidden></span>
              <div className="dd" id="nt"></div>
            </div>
          </div>
          <main id="view" tabIndex={-1}></main>
        </div>
      </div>
      <div id="pub" hidden></div>
      <div className="ov" id="ov" hidden></div>
      <div className="toast" id="ts" role="status" hidden></div>
    </>
  );
}
