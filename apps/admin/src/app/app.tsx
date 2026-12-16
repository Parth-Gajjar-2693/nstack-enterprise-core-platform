import { ApplicationShell } from '@nstack/engines';
import { applicationModules } from '@nstack/features';

export function App() {
  return <ApplicationShell modules={applicationModules} />;
}

export default App;
