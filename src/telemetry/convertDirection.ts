export type ConvertDirection =
    'from_postman'|'from_openapi'|'from_wsdl'|'from_http'|'from_bruno'|
    'to_postman';

export function convertDirectionFromKind(
    sourceKind: string|undefined): ConvertDirection|undefined {
  if (sourceKind === 'postman') {
    return 'from_postman';
  }
  if (sourceKind === 'openapi') {
    return 'from_openapi';
  }
  if (sourceKind === 'wsdl') {
    return 'from_wsdl';
  }
  if (sourceKind === 'http') {
    return 'from_http';
  }
  if (sourceKind === 'bruno') {
    return 'from_bruno';
  }
  return undefined;
}
