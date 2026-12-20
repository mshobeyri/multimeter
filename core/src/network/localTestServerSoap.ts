import {findTestServerCountry} from './localTestServerCountries';

const ISO_CODE = /<(?:[\w.-]+:)?sCountryISOCode\b[^>]*>\s*([^<]+?)\s*<\/(?:[\w.-]+:)?sCountryISOCode>/i;

export interface SoapResult {
  status: number;
  body: string;
}

/** Answer the test-server CountryName SOAP operation. */
export function executeTestServerSoap(bodyText: string): SoapResult {
  const match = ISO_CODE.exec(bodyText || '');
  if (!match) {
    return {
      status: 500,
      body: soapFault('CountryName requires sCountryISOCode'),
    };
  }
  const code = decodeXml(match[1]);
  const country = findTestServerCountry(code);
  if (!country) {
    return {
      status: 500,
      body: soapFault(`Unknown country code "${code}"`),
    };
  }
  return {
    status: 200,
    body: `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:m="https://test.mmt.dev/soap">
  <soap:Body>
    <m:CountryNameResponse>
      <m:CountryNameResult>${escapeXml(country.name)}</m:CountryNameResult>
    </m:CountryNameResponse>
  </soap:Body>
</soap:Envelope>`,
  };
}

function soapFault(message: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <soap:Fault>
      <faultcode>soap:Client</faultcode>
      <faultstring>${escapeXml(message)}</faultstring>
    </soap:Fault>
  </soap:Body>
</soap:Envelope>`;
}

function escapeXml(value: string): string {
  return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
}

function decodeXml(value: string): string {
  return value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .trim();
}
