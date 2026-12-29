import {buildVariableSuggestions} from './autoCompleteTokenCatalog';
import {buildDocumentKeySuggestions} from './autoCompleteDocumentKeys';
import {buildStepKeySuggestions} from './autoCompleteStepKeys';
import {buildMockKeySuggestions} from './autoCompleteMockKeys';

export const KeySuggestionsByParent = (monaco: any) => {
    const variablesSuggestions = buildVariableSuggestions(monaco);
    const docs = buildDocumentKeySuggestions(monaco);
    const steps = buildStepKeySuggestions(monaco);
    const mock = buildMockKeySuggestions(monaco, docs.dataImportSuggestion);

    const keySuggestionsByParent: Record<string, any[]> = {
        root: docs.rootSuggestions,
        general: variablesSuggestions,
        api: docs.apiSuggestions,
        test: docs.testSuggestions,
        suite: docs.suiteSuggestions,
        doc: docs.docSuggestions,
        loadtest: docs.loadtestSuggestions,
        report: docs.reportSuggestions,
        mock: mock.mockSuggestions,
        judge: docs.judgeSuggestions,
        engine: docs.engineValueSuggestions,
        'suite-mode': [
            {
                label: 'sequential',
                kind: monaco.languages.CompletionItemKind.EnumMember,
                insertText: ' sequential',
                detail: 'Run suite items one after another',
                documentation: 'Each item waits for the previous one, as if then sat between every item. then is not allowed.',
                sortText: '0sequential',
            },
            {
                label: 'parallel',
                kind: monaco.languages.CompletionItemKind.EnumMember,
                insertText: ' parallel',
                detail: 'Default suite mode',
                documentation: 'Items in a group run together. Use then to start the next group.',
                sortText: '1parallel',
            },
        ],
        services: docs.servicesSuggestions,
        html: docs.htmlSuggestions,
        env: docs.envSuggestions,
        setting: docs.envSettingSuggestions,
        http: docs.envHttpSettingSuggestions,
        certificates: docs.envCertificatesSuggestions,
        clients: docs.envCaClientSuggestions,
        type: docs.typeSuggestions,
        examples: docs.exampleSuggestions,
        steps: steps.stepsSuggestions,
        stages: docs.stageSuggestions,
        protocol: docs.protocolSuggestion,
        method: docs.methodSuggestions,
        auth: docs.authSuggestions,
        'auth-type': docs.authTypeSuggestions,
        format: docs.formatSuggestion,
        'format-value': docs.formatRequestValueSuggestion,
        'format-response-value': docs.formatResponseValueSuggestion,
        'format-keys': docs.formatKeySuggestions,
        graphql: docs.graphqlSuggestions,
        grpc: docs.grpcSuggestions,
        outputs: docs.outputsSuggestions,
        check: steps.checkAssertObjectKeySuggestions,
        assert: steps.checkAssertObjectKeySuggestions,
        operator: steps.operatorValueSuggestions,
        endpoints: mock.mockEndpointSuggestions,
        match: mock.mockMatchSuggestions,
        connection: mock.mockConnectionSuggestions,
        fallback: mock.mockFallbackSuggestions,
        'step-call': steps.callSiblings,
        'step-http': steps.httpSiblings,
        'step-check': steps.checkAssertSiblings,
        'step-assert': steps.checkAssertSiblings,
        'step-if': steps.ifSiblings,
        'step-for': steps.forRepeatSiblings,
        'step-repeat': steps.forRepeatSiblings,
        'step-data': steps.dataSiblings,
        'step-judge': steps.judgeSiblings,
        'judge-eval': steps.judgeEvalSiblings,
        'judge-context': steps.judgeContextSiblings,
        'step-report': steps.stepReportSuggestions,
        'report-level': steps.reportLevelValues,
        'expect-value': steps.expectValueOperatorSuggestions,
    };

    return keySuggestionsByParent;
};
