import { useEffect, useState } from 'react';

import { Moon, Sun } from 'lucide-react';

import { RackView } from '../src';
import { sampleData } from './sample-data';

export function App() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  return (
    <main className="bg-content min-h-screen p-6">
      <RackView
        data={sampleData}
        toolbarStart={
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-semibold">Data Rack</h1>
            <span className="text-muted-foreground text-xs">
              sample data
            </span>
            <button
              type="button"
              onClick={() => setDark((value) => !value)}
              aria-label="Toggle dark mode"
              className="hover:bg-muted flex size-8 items-center justify-center rounded-md border"
            >
              {dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>
          </div>
        }
      />
    </main>
  );
}
