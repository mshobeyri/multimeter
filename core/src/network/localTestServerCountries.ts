/** Shared country rows for the test server GraphQL and SOAP endpoints. */
export interface TestServerCountry {
  code: string;
  name: string;
  capital: string|null;
}

export const TEST_SERVER_COUNTRIES: TestServerCountry[] = [
  {code: 'AD', name: 'Andorra', capital: 'Andorra la Vella'},
  {code: 'NL', name: 'Netherlands', capital: 'Amsterdam'},
  {code: 'US', name: 'United States', capital: 'Washington'},
];

export function findTestServerCountry(code: string): TestServerCountry|undefined {
  const wanted = code.trim().toUpperCase();
  return TEST_SERVER_COUNTRIES.find((country) => country.code === wanted);
}
