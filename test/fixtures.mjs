// Fictional fixtures for trying the workflow without a job-source key.
export const samples = [
  { title: 'CAE Berechnungsingenieur Crash · LS-DYNA', company: 'Sample Automotive', location: 'Stuttgart, Germany', contract: 'Vollzeit',
    description: 'Sie entwickeln FE-Modelle für Crashsimulation, führen Gesamtfahrzeugberechnungen mit LS-DYNA durch und stimmen Ihre Ergebnisse mit Versuch und Konstruktion ab. Erfahrung in CAE, FEM, passiver Sicherheit und ANSA ist willkommen. Deutsch B2 und Englisch sind ausreichend.' },
  { title: 'Structural Analysis Engineer · FEA', company: 'Sample Structures', location: 'München, Germany', contract: 'Full-time',
    description: 'You develop finite element models for structural analysis and work with the test team to correlate results. FEA work includes Abaqus, fatigue and validation. You will work in English across disciplines.' },
  { title: 'CAD Konstrukteur · Freelance', company: 'Sample Design', location: 'Aachen, Germany', contract: 'Freelance',
    description: 'Für ein befristetes Projekt erstellen Sie CAD-Modelle in CATIA, pflegen Zeichnungen und koordinieren Schnittstellen mit der mechanischen Konstruktion. Sie arbeiten eigenständig und stimmen Änderungen wöchentlich mit dem Kunden ab.' },
  { title: 'Senior CAE Engineer Crash', company: 'Sample Mobility', location: 'Wolfsburg, Germany', contract: 'Vollzeit',
    description: 'Leiten Sie Fahrzeugprojekte mit Crashsimulation, modellieren Sie Bauteile mit LS-DYNA und prüfen Sie Anpassungen mit dem Versuch. Mindestens 10 Jahre Berufserfahrung im Bereich CAE sind erforderlich. Verhandlungssichere Deutschkenntnisse sind erforderlich.' },
  { title: 'Software Engineer · Simulation Platform', company: 'Sample Platform', location: 'Berlin, Germany', contract: 'Full-time',
    description: 'Maintain web services and data pipelines for a simulation platform. You will use TypeScript to develop customer dashboards and manage deployments in a small software engineering team.' }
].map((job, i) => ({ ...job, url: `https://example.com/jobcraft-sample/${i + 1}`, detail: 'full', source: 'Fictional sample' }));
