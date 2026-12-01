import * as providers from '../../providers';

describe('providers barrel', () => {
  const fetcherNames = Object.keys(providers).filter((k) => k.endsWith('Fetcher'));

  it('exports a fetcher for every provider module', () => {
    expect(fetcherNames.length).toBeGreaterThanOrEqual(30);
    expect(new Set(fetcherNames).size).toBe(fetcherNames.length);
  });

  it.each(fetcherNames)('%s implements the Fetcher contract', (name) => {
    const Ctor = (providers as Record<string, any>)[name];
    const fetcher = new Ctor();
    expect(typeof fetcher.transformQuery).toBe('function');
    expect(typeof fetcher.extractData).toBe('function');
    expect(typeof fetcher.transformData).toBe('function');
  });

  it('exports query and data schemas alongside fetchers', () => {
    const schemas = Object.keys(providers).filter((k) => k.endsWith('Schema'));
    expect(schemas.length).toBeGreaterThan(fetcherNames.length);
    for (const key of schemas) {
      expect(typeof (providers as Record<string, any>)[key].parse).toBe('function');
    }
  });
});
