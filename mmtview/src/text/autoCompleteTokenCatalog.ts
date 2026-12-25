import {loadEnvVariables} from '../workspaceStorage';
import {JSONValue} from 'mmt-core/data/CommonData';
import {Current, Random} from 'mmt-core';

export function buildVariableSuggestions(monaco: any): any[] {
    const variablesSuggestions: any[] = [];

    // Dynamic random token suggestions sourced from Random.RANDOM_TOKEN_MAP (single source of truth)
    const randomTokenSuggestions = Object.keys(Random.RANDOM_TOKEN_MAP)
        .sort()
        .map(name => ({
            label: 'r:' + name,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ' r:' + name,
            detail: `Random ${name} value`,
            documentation: `Generates a random ${name} at runtime. Token form r:${name}.`
        }));
    variablesSuggestions.push(...randomTokenSuggestions);
    const parameterizedRandomSuggestions = Object.entries(
        Random.RANDOM_TOKEN_PARAMETER_ARITY).map(([name, arity]) => {
            return {
                label: `r:${name}(${arity.signature})`,
                kind: monaco.languages.CompletionItemKind.Function,
                insertText: ` r:${name}(${arity.snippet})`,
                insertTextRules:
                    monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                detail: `Parameterized random ${name}`,
                documentation:
                    `Generates r:${name} using ${arity.description}.`,
            };
        });
    variablesSuggestions.push(...parameterizedRandomSuggestions);

    // Dynamic current token suggestions sourced from Current.CURRENT_TOKEN_MAP
    const currentTokenSuggestions = Object.keys(Current.CURRENT_TOKEN_MAP)
        .sort()
        .map(name => ({
            label: 'c:' + name,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ' c:' + name,
            detail: `Current ${name} value`,
            documentation: `Inserts current ${name} at runtime. Token form c:${name}.`
        }));
    variablesSuggestions.push(...currentTokenSuggestions);
    const offsetCurrentSuggestions = Current.CURRENT_TOKEN_OFFSET_NAMES.map(
        name => ({
            label: `c:${name}(offset)`,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ` c:${name}(\${1:+1h1m})`,
            insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: `Current ${name} with signed offset`,
            documentation:
                `Shifts c:${name} by a signed duration such as +1h1m or -1d2m1s.`,
        }));
    variablesSuggestions.push(...offsetCurrentSuggestions);
    const aliasCurrentSuggestions = Object.entries(
        Current.CURRENT_FUTURE_PAST_ALIASES).map(([name, alias]) => ({
            label: `c:${name}(duration)`,
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: ` c:${name}(\${1:1h})`,
            insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: `Current ${alias.base} shifted ${alias.direction}`,
            documentation:
                `Shifts c:${alias.base} ${alias.direction} by an unsigned duration such as 1h or 2d4h.`,
        }));
    variablesSuggestions.push(...aliasCurrentSuggestions);

    // Env suggestions are rebuilt on every storage load (panel refresh, add,
    // setenv). Replace the e: slice instead of appending or duplicates pile up.
    const envSuggestionsStart = variablesSuggestions.length;
    loadEnvVariables((variables: { name: string; label: string; value: JSONValue }[]) => {
        variablesSuggestions.length = envSuggestionsStart;
        const seen = new Set<string>();
        for (const envVar of variables || []) {
            const name = typeof envVar?.name === 'string' ? envVar.name : '';
            if (!name || seen.has(name)) {
                continue;
            }
            seen.add(name);
            variablesSuggestions.push({
                label: 'e:' + name,
                kind: monaco.languages.CompletionItemKind.Variable,
                insertText: ' e:' + name,
                documentation: envVar.label || `Environment variable: ${name}`,
                detail: `${name}: ${envVar.value || 'undefined'}`,
            });
        }
    });
    return variablesSuggestions;
}
