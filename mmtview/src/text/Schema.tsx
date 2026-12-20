import { opsList } from 'mmt-core/data/TestData';
import { builtinJudgeCheckSchemaProperties } from 'mmt-core/judge/judgeChecks';

export const GeneralSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties: {
        type: { type: 'string', enum: ['api', 'env', 'test', 'suite', 'loadtest', 'doc', 'server', 'judge', 'report'] },
    }
}

/** Keep in sync with CheckOps via opsList (plus fuzzy percent / time velocity). */
const CheckOperatorSchema = {
    type: 'string',
    anyOf: [
        { enum: [...opsList] },
        { pattern: '^[<>]([0-9]|[1-9][0-9]|100)%$' },
        { pattern: '^[!=](\\d+(\\.\\d+)?(ms|s|m|h|d|w))+~$' }
    ]
};

const DataImportSchema = {
    type: 'object',
    description: `Alias -> data file path. Supports .json, .yaml, .yml, and .csv files. Values are referenced with \${alias.path}.`,
    additionalProperties: { type: 'string' }
};

const DataRefStringSchema = {
    type: 'string',
    pattern: '^\\$\\{\\s*[A-Za-z_][A-Za-z0-9_-]*(?:\\.[A-Za-z_][A-Za-z0-9_-]*|\\[(?:-?\\d+(?::-?\\d*)?|[A-Za-z_][A-Za-z0-9_]*)\\])*\\s*\\}$',
    description: 'Data import reference, resolved before execution.'
};

const dataRefOr = (...schemas: any[]) => ({
    anyOf: [
        DataRefStringSchema,
        ...schemas
    ]
});

const FormatEnumSchema = { type: 'string', enum: ['none', 'json', 'xml', 'xmle', 'text', 'html', 'urlencoded', 'binary', 'multipart'] };
const AutoFormatEnumSchema = { type: 'string', enum: [...FormatEnumSchema.enum, 'auto'] };
const ResponseFormatEnumSchema = {
  type: 'string',
  enum: FormatEnumSchema.enum.filter((value: string) => value !== 'none'),
};
const AutoResponseFormatEnumSchema = {
  type: 'string',
  enum: [...ResponseFormatEnumSchema.enum, 'auto'],
};

/** Scalar format or `{ request, response }` when they differ. */
const FormatSpecSchema = {
    anyOf: [
        AutoFormatEnumSchema,
        {
            type: 'object',
            properties: {
                request: AutoFormatEnumSchema,
                response: AutoResponseFormatEnumSchema,
            },
            additionalProperties: false,
        },
    ],
};

/**
 * Request/response payload. JSON Schema `object` does not include arrays, but
 * runtime bodies do: JSON lists, multipart parts lists, raw strings, scalars, null.
 */
const BodySchema = {
    anyOf: [
        { type: 'string' },
        { type: 'number' },
        { type: 'boolean' },
        { type: 'object', additionalProperties: true },
        { type: 'array' },
        { type: 'null' }
    ]
};

/** Header/query/cookie values. YAML leaves unquoted numbers and bools as scalars. */
const StringMapSchema = {
    type: 'object',
    additionalProperties: {
        anyOf: [
            { type: 'string' },
            { type: 'number' },
            { type: 'boolean' }
        ]
    }
};

export const SuiteSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type'],
    anyOf: [
        { required: ['items'] },
        { required: ['tests'] },
    ],
    properties: {
        type: { type: 'string', enum: ['suite'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        mode: { type: 'string', enum: ['parallel', 'sequential'] },
        filter: {
            oneOf: [
                { type: 'array', items: { type: 'string' } },
                {
                    type: 'object',
                    properties: {
                        only: { type: 'array', items: { type: 'string' } },
                        skip: { type: 'array', items: { type: 'string' } },
                    },
                    additionalProperties: false,
                },
            ],
        },
        import: DataImportSchema,
        servers: { type: 'array', items: { type: 'string' } },
        environment: {
            type: 'object',
            properties: {
                preset: { type: 'string' },
                file: { type: 'string' },
                variables: {
                    type: 'object',
                    additionalProperties: {
                        anyOf: [
                            { type: 'string' },
                            { type: 'number' },
                            { type: 'boolean' },
                            { type: 'null' }
                        ]
                    }
                }
            },
            additionalProperties: false
        },
        export: {
            type: 'array',
            items: { type: 'string' }
        },
        params: {
            type: 'object',
            additionalProperties: {
                anyOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { type: 'boolean' },
                ]
            }
        },
        items: {
            type: 'array',
            items: {
                anyOf: [
                    { type: 'string' }
                ]
            }
        },
        tests: {
            type: 'array',
            description: 'Deprecated alias for items.',
            items: {
                anyOf: [
                    { type: 'string' }
                ]
            }
        }
    },
    additionalProperties: false
};
export const LoadTestSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type', 'test', 'repeat'],
    properties: {
        type: { type: 'string', enum: ['loadtest'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        import: DataImportSchema,
        environment: {
            type: 'object',
            properties: {
                preset: { type: 'string' },
                file: { type: 'string' },
                variables: {
                    type: 'object',
                    additionalProperties: {
                        anyOf: [
                            { type: 'string' },
                            { type: 'number' },
                            { type: 'boolean' },
                            { type: 'null' }
                        ]
                    }
                }
            },
            additionalProperties: false
        },
        threads: dataRefOr({ type: 'number', default: 1 }),
        repeat: {
            anyOf: [
                { type: 'number' },
                { type: 'string' }
            ]
        },
        rampup: { type: 'string', default: '0s' },
        export: {
            type: 'array',
            items: { type: 'string' }
        },
        test: { type: 'string' }
    },
    additionalProperties: false
};

export const APISchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type', 'url'],
    properties: {
        type: { type: 'string', enum: ['api'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        import: DataImportSchema,
        inputs: {
            type: 'object',
            additionalProperties: {
                anyOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { type: 'boolean' },
                    { type: 'object' },
                    { type: 'array' },
                    { type: 'null' }
                ]
            }
        },
        outputs: {
            type: 'object',
            additionalProperties: { type: 'string' }
        },
        setenv: {
            type: 'object',
            additionalProperties: { type: 'string' }
        },
        protocol: dataRefOr({ type: 'string', enum: ['http', 'ws', 'graphql', 'grpc'] }),
        method: dataRefOr({
            type: 'string',
            enum: ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']
        }),
        timeout: dataRefOr({ type: 'number', minimum: 0 }),
        format: dataRefOr(FormatSpecSchema),
        url: { type: 'string' },
        headers: StringMapSchema,
        query: StringMapSchema,
        cookies: StringMapSchema,
        body: BodySchema,
        graphql: {
            type: 'object',
            properties: {
                operation: { type: 'string' },
                variables: {
                    type: 'object',
                    additionalProperties: {
                        anyOf: [
                            { type: 'string' },
                            { type: 'number' },
                            { type: 'boolean' },
                            { type: 'object' },
                            { type: 'array' },
                            { type: 'null' }
                        ]
                    }
                },
                operationName: { type: 'string' }
            },
            required: ['operation'],
            additionalProperties: false
        },
        grpc: {
            type: 'object',
            properties: {
                proto: { type: 'string' },
                service: { type: 'string' },
                method: { type: 'string' },
                stream: dataRefOr({ type: 'string', enum: ['server', 'client', 'bidi'] }),
                message: dataRefOr({
                    type: 'object',
                    additionalProperties: true
                })
            },
            required: ['service', 'method'],
            additionalProperties: false
        },
        auth: {
            anyOf: [
                { type: 'string', enum: ['none'] },
                {
                    type: 'object',
                    properties: {
                        type: { type: 'string', enum: ['bearer', 'basic', 'api-key', 'oauth2'] },
                        token: { type: 'string' },
                        username: { type: 'string' },
                        password: { type: 'string' },
                        header: { type: 'string' },
                        query: { type: 'string' },
                        value: { type: 'string' },
                        grant: { type: 'string', enum: ['client_credentials'] },
                        token_url: { type: 'string' },
                        client_id: { type: 'string' },
                        client_secret: { type: 'string' },
                        scope: { type: 'string' },
                    },
                    required: ['type'],
                    additionalProperties: false
                }
            ]
        },
        examples: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    name: { type: 'string' },
                    description: { type: 'string' },
                    inputs: {
                        type: 'object',
                        additionalProperties: {
                            anyOf: [
                                { type: 'string' },
                                { type: 'number' },
                                { type: 'boolean' },
                                { type: 'object' },
                                { type: 'array' },
                                { type: 'null' }
                            ]
                        }
                    },
                    outputs: {
                        type: 'object',
                        additionalProperties: {
                            anyOf: [
                                { type: 'string' },
                                { type: 'number' },
                                { type: 'boolean' },
                                { type: 'object' },
                                { type: 'array' },
                                { type: 'null' }
                            ]
                        }
                    },
                    expect: {
                        type: 'object',
                        additionalProperties: {
                            anyOf: [
                                { type: 'string' },
                                { type: 'number' },
                                { type: 'boolean' },
                                { type: 'object' },
                                { type: 'array' },
                                { type: 'null' }
                            ]
                        }
                    },
                    require: {
                        type: 'object',
                        additionalProperties: {
                            anyOf: [
                                { type: 'string' },
                                { type: 'number' },
                                { type: 'boolean' },
                                { type: 'object' },
                                { type: 'array' },
                                { type: 'null' }
                            ]
                        }
                    }
                },
                anyOf: [
                    { required: ['id'] },
                    { required: ['name'] }
                ],
                additionalProperties: false
            }
        }
    },
    allOf: [
        {
            if: {
                properties: {
                    protocol: { const: 'graphql' }
                },
                required: ['protocol']
            },
            then: {
                required: ['graphql']
            }
        },
        {
            if: {
                properties: {
                    protocol: { const: 'grpc' }
                },
                required: ['protocol']
            },
            then: {
                required: ['grpc']
            }
        }
    ],
    additionalProperties: false
};

export const EnvSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type'],
    properties: {
        type: { type: 'string', enum: ['env'] },
        import: DataImportSchema,
        variables: {
            type: 'object',
            additionalProperties: {
                anyOf: [
                    { type: 'string' },
                    { type: 'object', additionalProperties: true },
                    {
                        type: 'array',
                        items: {
                            anyOf: [
                                { type: 'string' },
                                { type: 'number' },
                                { type: 'boolean' },
                                { type: 'object' },
                                { type: 'array' },
                                { type: 'null' }
                            ]
                        }
                    }
                ]
            },
        },
        presets: {
            type: 'object',
            additionalProperties: {
                type: 'object',
                additionalProperties: {
                    type: 'object',
                    additionalProperties: {
                        anyOf: [
                            { type: 'string' },
                            { type: 'number' },
                            { type: 'boolean' },
                            { type: 'object' },
                            { type: 'array' },
                            { type: 'null' }
                        ]
                    }
                }
            }
        },
        setting: {
            type: 'object',
            properties: {
                http: {
                    type: 'object',
                    properties: {
                        version: dataRefOr({ type: 'string', enum: ['auto', '1', '1.1', '2'] }),
                        timeout: dataRefOr({ type: 'number', minimum: 0 })
                    },
                    additionalProperties: false
                }
            },
            additionalProperties: false
        },
        certificates: {
            type: 'object',
            properties: {
                server_ca: {
                    anyOf: [
                        { type: 'string', description: 'Server CA certificate file' },
                        {
                            type: 'object',
                            properties: {
                                path: {
                                    type: 'string',
                                    description: 'Legacy server CA certificate file path'
                                },
                                paths: {
                                    type: 'array',
                                    items: { type: 'string' },
                                    description: 'Legacy paths to server CA certificate files'
                                },
                            },
                            additionalProperties: false
                        }
                    ]
                },
                clients: dataRefOr({
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            name: { type: 'string', description: 'Certificate name' },
                            host: { type: 'string', description: 'Host pattern (e.g., *, *:8443, example.com, *.example.com)' },
                            cert: { type: 'string', description: 'Path to client certificate file (.pem, .crt, .cer). Use with key; do not set pfx on the same client.' },
                            key: { type: 'string', description: 'Path to client private key file (.key, .pem). Use with cert; do not set pfx on the same client.' },
                            pfx: { type: 'string', description: 'Path to client PKCS#12 bundle (.pfx, .p12). Alternative to cert+key; do not set cert or key on the same client.' },
                            passphrase_plain: { type: 'string', description: 'Plain text passphrase. Alternative to passphrase_env; do not set both.' },
                            passphrase_env: { type: 'string', description: 'Environment variable for passphrase. Alternative to passphrase_plain; do not set both.' }
                        },
                        additionalProperties: false
                    }
                })
            },
            additionalProperties: false
        }
    },
    additionalProperties: false
};

export const TestSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type'],
    $defs: {
        judgeEvalBlock: {
            type: 'object',
            description: 'Metrics (name → threshold) plus optional free-text criteria',
            properties: {
                criteria: {
                    type: 'array',
                    items: { type: 'string' }
                },
                ...builtinJudgeCheckSchemaProperties(),
            },
            additionalProperties: {
                anyOf: [
                    { type: 'number' },
                    {
                        type: 'object',
                        properties: {
                            threshold: { type: 'number' }
                        },
                        additionalProperties: true
                    }
                ]
            }
        }
    },
    properties: {
        type: { type: 'string', enum: ['test'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        import: {
            type: 'object',
            description: `Alias -> import path. Supports .mmt tests/APIs, data files (.json/.yaml/.yml/.csv), and JS helper modules (.js/.cjs/.mjs). Data values are referenced with \${alias.path}.`,
            additionalProperties: { type: 'string' }
        },
        inputs: {
            type: 'object',
            additionalProperties: {
                anyOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { type: 'boolean' },
                    { type: 'object' },
                    { type: 'array' },
                    { type: 'null' }
                ]
            }
        },
        outputs: {
            type: 'object',
            additionalProperties: {
                anyOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { type: 'boolean' },
                    { type: 'object' },
                    { type: 'array' },
                    { type: 'null' }
                ]
            }
        },
        cache: {
            type: ['number', 'string'],
            description:
                'Optional call-cache TTL for imported uses of this test. Duration (same as repeat/delay, e.g. 5m), epoch seconds, or a date/time string containing ":". Same title + inputs within one top-level run (test or suite hierarchy) reuse outputs and skip the callee body until TTL expires or the run finishes.',
        },
        steps: {
            type: 'array',
            items: {
                anyOf: [
                    // imported call step
                    {
                        type: 'object',
                        required: ['call'],
                        properties: {
                            call: { type: 'string', minLength: 1 },
                            id: { type: 'string' },
                            title: { type: 'string' },
                            inputs: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            },
                            expect: {
                                type: 'object',
                                description: 'Map of output field names to expected values. Soft — logs failures but continues.',
                                additionalProperties: {
                                    oneOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'null' },
                                        { type: 'object' },
                                        {
                                            type: 'array',
                                            items: {
                                                anyOf: [
                                                    { type: 'string' },
                                                    { type: 'number' },
                                                    { type: 'boolean' },
                                                    { type: 'object' },
                                                    { type: 'array' },
                                                    { type: 'null' }
                                                ]
                                            }
                                        }
                                    ]
                                }
                            },
                            require: {
                                type: 'object',
                                description: 'Map of output field names to required values. Hard — failures stop the test (like assert). Same shape as expect.',
                                additionalProperties: {
                                    oneOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'null' },
                                        { type: 'object' },
                                        {
                                            type: 'array',
                                            items: {
                                                anyOf: [
                                                    { type: 'string' },
                                                    { type: 'number' },
                                                    { type: 'boolean' },
                                                    { type: 'object' },
                                                    { type: 'array' },
                                                    { type: 'null' }
                                                ]
                                            }
                                        }
                                    ]
                                }
                            },
                            debug: {
                                oneOf: [
                                    { type: 'boolean', enum: [true] },
                                    {
                                        type: 'object',
                                        description: 'Map of output field names to debug-inspect. Same syntax as expect but never fails.',
                                        additionalProperties: {
                                            oneOf: [
                                                { type: 'string' },
                                                { type: 'number' },
                                                { type: 'boolean' },
                                                {
                                                    type: 'array',
                                                    items: {
                                                        anyOf: [
                                                            { type: 'string' },
                                                            { type: 'number' },
                                                            { type: 'boolean' }
                                                        ]
                                                    }
                                                }
                                            ]
                                        }
                                    }
                                ]
                            },
                            report: {
                                oneOf: [
                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                    {
                                        type: 'object',
                                        properties: {
                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                        },
                        additionalProperties: false
                    },
                    // inline HTTP request step
                    {
                        type: 'object',
                        required: ['http'],
                        properties: {
                            http: { type: 'string', minLength: 1 },
                            id: { type: 'string' },
                            title: { type: 'string' },
                            method: {
                                type: 'string',
                                enum: ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']
                            },
                            timeout: { type: 'number', minimum: 0 },
                            format: FormatSpecSchema,
                            headers: StringMapSchema,
                            query: StringMapSchema,
                            body: BodySchema,
                            outputs: {
                                type: 'object',
                                additionalProperties: { type: 'string' }
                            },
                            expect: {
                                type: 'object',
                                description: 'Map of response paths (for example body.message) to expected values. Soft — logs failures but continues.',
                                additionalProperties: {
                                    oneOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'null' },
                                        { type: 'object' },
                                        {
                                            type: 'array',
                                            items: {
                                                anyOf: [
                                                    { type: 'string' },
                                                    { type: 'number' },
                                                    { type: 'boolean' },
                                                    { type: 'object' },
                                                    { type: 'array' },
                                                    { type: 'null' }
                                                ]
                                            }
                                        }
                                    ]
                                }
                            },
                            require: {
                                type: 'object',
                                description: 'Map of response paths to required values. Hard — failures stop the test. Same shape as expect.',
                                additionalProperties: {
                                    oneOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'null' },
                                        { type: 'object' },
                                        {
                                            type: 'array',
                                            items: {
                                                anyOf: [
                                                    { type: 'string' },
                                                    { type: 'number' },
                                                    { type: 'boolean' },
                                                    { type: 'object' },
                                                    { type: 'array' },
                                                    { type: 'null' }
                                                ]
                                            }
                                        }
                                    ]
                                }
                            },
                            debug: {
                                oneOf: [
                                    { type: 'boolean', enum: [true] },
                                    { type: 'object', additionalProperties: true }
                                ]
                            },
                            report: {
                                oneOf: [
                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                    {
                                        type: 'object',
                                        properties: {
                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                        },
                        additionalProperties: false
                    },
                    // check step
                    {
                        type: 'object',
                        required: ['check'],
                        properties: {
                            check: {
                                oneOf: [
                                    { type: 'string' },
                                    {
                                        type: 'object',
                                        required: ['actual', 'expected'],
                                        properties: {
                                            actual: {},
                                            expected: {},
                                            operator: CheckOperatorSchema,
                                            title: { type: 'string' },
                                            details: { type: 'string' },
                                            report: {
                                                oneOf: [
                                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                                    {
                                                        type: 'object',
                                                        properties: {
                                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                                        },
                                                        additionalProperties: false
                                                    }
                                                ]
                                            },
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                            title: { type: 'string' },
                            details: { type: 'string' },
                            report: {
                                oneOf: [
                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                    {
                                        type: 'object',
                                        properties: {
                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                        },
                        additionalProperties: false
                    },
                    // assert step
                    {
                        type: 'object',
                        required: ['assert'],
                        properties: {
                            assert: {
                                oneOf: [
                                    { type: 'string' },
                                    {
                                        type: 'object',
                                        required: ['actual', 'expected'],
                                        properties: {
                                            actual: {},
                                            expected: {},
                                            operator: CheckOperatorSchema,
                                            title: { type: 'string' },
                                            details: { type: 'string' },
                                            report: {
                                                oneOf: [
                                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                                    {
                                                        type: 'object',
                                                        properties: {
                                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                                        },
                                                        additionalProperties: false
                                                    }
                                                ]
                                            },
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                            title: { type: 'string' },
                            details: { type: 'string' },
                            report: {
                                oneOf: [
                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                    {
                                        type: 'object',
                                        properties: {
                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            },
                        },
                        additionalProperties: false
                    },
                    // if step
                    {
                        type: 'object',
                        required: ['if'],
                        properties: {
                            if: { type: 'string' },
                            steps: { $ref: '#/properties/steps' },
                            else: { $ref: '#/properties/steps' },
                        },
                        additionalProperties: false
                    },
                    // for step
                    {
                        type: 'object',
                        required: ['for'],
                        properties: {
                            for: { type: 'string' },
                            steps: { $ref: '#/properties/steps' }
                        },
                        additionalProperties: false
                    },
                    // repeat step
                    {
                        type: 'object',
                        required: ['repeat'],
                        properties: {
                            repeat: { type: ['integer', 'string', 'boolean', 'object', 'array', 'null'] },
                            steps: { $ref: '#/properties/steps' }
                        },
                        additionalProperties: false
                    },
                    // delay step
                    {
                        type: 'object',
                        required: ['delay'],
                        properties: {
                            delay: {
                                anyOf: [
                                    { type: 'integer' },
                                    { type: 'number' },
                                    { type: 'string' }
                                ]
                            }
                        },
                        additionalProperties: false
                    },
                    // js step
                    {
                        type: 'object',
                        required: ['js'],
                        properties: {
                            js: { type: 'string' }
                        },
                        additionalProperties: false
                    },
                    // print step
                    {
                        type: 'object',
                        required: ['print'],
                        properties: {
                            print: { type: 'string' }
                        },
                        additionalProperties: false
                    },
                    // run step (start a mock server)
                    {
                        type: 'object',
                        required: ['run'],
                        properties: {
                            run: { type: 'string' }
                        },
                        additionalProperties: false
                    },
                    // judge step — context + soft expect / hard require; one report box
                    {
                        type: 'object',
                        required: ['judge', 'context'],
                        properties: {
                            judge: { type: 'string', minLength: 1 },
                            id: { type: 'string' },
                            title: { type: 'string' },
                            context: {
                                type: 'object',
                                additionalProperties: true
                            },
                            expect: { $ref: '#/$defs/judgeEvalBlock' },
                            require: { $ref: '#/$defs/judgeEvalBlock' },
                            report: {
                                anyOf: [
                                    { type: 'string', enum: ['all', 'fails', 'none'] },
                                    {
                                        type: 'object',
                                        properties: {
                                            internal: { type: 'string', enum: ['all', 'fails', 'none'] },
                                            external: { type: 'string', enum: ['all', 'fails', 'none'] }
                                        },
                                        additionalProperties: false
                                    }
                                ]
                            }
                        },
                        anyOf: [
                            { required: ['expect'] },
                            { required: ['require'] }
                        ],
                        additionalProperties: false
                    },
                    // set step
                    {
                        type: 'object',
                        required: ['set'],
                        properties: {
                            set: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            }
                        },
                        additionalProperties: false
                    },
                    // var step
                    {
                        type: 'object',
                        required: ['var'],
                        properties: {
                            var: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            }
                        },
                        additionalProperties: false
                    },
                    {
                        type: 'object',
                        required: ['const'],
                        properties: {
                            const: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            }
                        },
                        additionalProperties: false
                    },
                    {
                        type: 'object',
                        required: ['let'],
                        properties: {
                            let: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            }
                        },
                        additionalProperties: false
                    },
                    {
                        type: 'object',
                        required: ['setenv'],
                        properties: {
                            setenv: {
                                type: 'object',
                                additionalProperties: {
                                    anyOf: [
                                        { type: 'string' },
                                        { type: 'number' },
                                        { type: 'boolean' },
                                        { type: 'object' },
                                        { type: 'array' },
                                        { type: 'null' }
                                    ]
                                }
                            }
                        },
                        additionalProperties: false
                    }
                ]
            }
        },
        stages: {
            type: 'array',
            items: {
                type: 'object',
                required: ['id', 'steps'],
                properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    condition: { type: 'string' },
                    after: {
                        anyOf: [
                            { type: 'string' },
                            { type: 'array', items: { type: 'string' } }
                        ]
                    },
                    steps: { $ref: '#/properties/steps' }
                },
                additionalProperties: false
            }
        }
    },
    additionalProperties: false,
    // Allow either steps or stages or both at the root
    anyOf: [
        { required: ['steps'] },
        { required: ['stages'] }
    ]
};

/** `type: judge` — AI judge resource (engine/model/url/auth). */
export const JudgeSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type', 'engine', 'model', 'url'],
    properties: {
        type: { type: 'string', enum: ['judge'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        engine: {
            type: 'string',
            enum: ['ollama', 'openai', 'anthropic', 'google', 'azure-openai']
        },
        model: { type: 'string', minLength: 1 },
        url: { type: 'string', minLength: 1 },
        auth: {
            anyOf: [
                { type: 'string', enum: ['none'] },
                {
                    type: 'object',
                    properties: {
                        type: { type: 'string', enum: ['bearer', 'basic', 'api-key', 'oauth2'] },
                        token: { type: 'string' },
                        username: { type: 'string' },
                        password: { type: 'string' },
                        header: { type: 'string' },
                        query: { type: 'string' },
                        value: { type: 'string' },
                        grant: { type: 'string', enum: ['client_credentials'] },
                        token_url: { type: 'string' },
                        client_id: { type: 'string' },
                        client_secret: { type: 'string' },
                        scope: { type: 'string' },
                    },
                    required: ['type'],
                    additionalProperties: false
                }
            ]
        },
        options: {
            type: 'object',
            properties: {
                temperature: { type: 'number' },
                timeout: {
                    anyOf: [
                        { type: 'number' },
                        { type: 'string' }
                    ]
                }
            },
            additionalProperties: true
        },
        defaults: {
            type: 'object',
            properties: {
                checks: {
                    type: 'object',
                    properties: builtinJudgeCheckSchemaProperties({ includeDescription: false }),
                    additionalProperties: {
                        anyOf: [
                            { type: 'number' },
                            { type: 'object', additionalProperties: true }
                        ]
                    }
                },
                criteria: {
                    type: 'array',
                    items: { type: 'string' }
                }
            },
            additionalProperties: false
        }
    },
    additionalProperties: false
};

export const MockSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type', 'port', 'endpoints'],
    properties: {
        type: { type: 'string', enum: ['server'] },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        import: DataImportSchema,
        protocol: {
            oneOf: [
                { type: 'string', enum: ['http', 'https', 'ws'] },
                { type: 'string', description: 'Env token, e.g. e:MOCK_PROTOCOL or <<e:MOCK_PROTOCOL>>' },
            ],
        },
        port: {
            oneOf: [
                { type: 'number', minimum: 1, maximum: 65535 },
                { type: 'string', description: 'Port number or env token, e.g. e:MOCK_PORT or <<e:MOCK_PORT>>' },
            ],
        },
        connection: {
            type: 'object',
            properties: {
                mode: { type: 'string', enum: ['plain', 'tls', 'mtls'], default: 'plain' },
                cert: { type: 'string' },
                key: { type: 'string' },
                client_ca: { type: 'string' }
            },
            additionalProperties: false
        },
        cors: { type: 'boolean' },
        delay: { type: 'number', minimum: 0 },
        headers: StringMapSchema,
        endpoints: {
            type: 'array',
            items: {
                type: 'object',
                required: ['path'],
                properties: {
                    method: { type: 'string', enum: ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'] },
                    path: { type: 'string' },
                    name: { type: 'string' },
                    match: {
                        type: 'object',
                        properties: {
                            body: { type: 'object', additionalProperties: true },
                            headers: StringMapSchema,
                            query: StringMapSchema
                        },
                        additionalProperties: false
                    },
                    status: { type: 'number', minimum: 100, maximum: 599 },
                    format: FormatEnumSchema,
                    headers: StringMapSchema,
                    body: BodySchema,
                    delay: { type: 'number', minimum: 0 },
                    reflect: { type: 'boolean' },
                    messages: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                match: { type: 'object', additionalProperties: true },
                                body: BodySchema,
                                format: FormatEnumSchema,
                                delay: { type: 'number', minimum: 0 }
                            },
                            additionalProperties: false
                        }
                    }
                },
                additionalProperties: false
            }
        },
        proxy: { type: 'string' },
        fallback: {
            type: 'object',
            properties: {
                status: { type: 'number' },
                format: FormatEnumSchema,
                headers: StringMapSchema,
                body: BodySchema
            },
            additionalProperties: false
        }
    },
    additionalProperties: false
};

/** Suite `params` land on report overview as extra scalars (string|number|boolean). */
const ReportOverviewParamValueSchema = {
    anyOf: [
        { type: 'string' },
        { type: 'number' },
        { type: 'boolean' },
    ],
};

const ReportOverviewPropertiesSchema = {
    started_at: { type: 'string' },
    timestamp: { type: 'string' },
    finished_at: { type: 'string' },
    ended_at: { type: 'string' },
    duration: { type: 'string' },
    checks: { type: 'integer' },
    tests: { type: 'integer' },
    passed: { type: 'integer' },
    failed: { type: 'integer' },
    iterations: { type: 'integer' },
    requests: { type: 'integer' },
    successes: { type: 'integer' },
    failures: { type: 'integer' },
    success_rate: { type: 'number' },
    failed_rate: { type: 'number' },
    error_rate: { type: 'number' },
    throughput: { type: 'number' },
    data_received: { type: 'number' },
    data_sent: { type: 'number' },
    errors: { type: 'integer' },
    skipped: { type: 'integer' },
    commit: { type: 'string' },
    git_commit: { type: 'string' },
    gitCommit: { type: 'string' },
    branch: { type: 'string' },
    git_branch: { type: 'string' },
    gitBranch: { type: 'string' },
    tag: { type: 'string' },
    git_tag: { type: 'string' },
    gitTag: { type: 'string' },
};

export const ReportSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type'],
    properties: {
        type: { type: 'string', enum: ['report'] },
        kind: { type: 'string', enum: ['functional', 'load'] },
        name: { type: 'string' },
        started_at: { type: 'string' },
        timestamp: { type: 'string' },
        duration: { type: 'string' },
        cancelled: { type: 'boolean' },
        overview: {
            type: 'object',
            properties: ReportOverviewPropertiesSchema,
            // Allow suite `params` extras (e.g. version, build) alongside known fields.
            additionalProperties: ReportOverviewParamValueSchema
        },
        summary: {
            type: 'object',
            properties: ReportOverviewPropertiesSchema,
            additionalProperties: ReportOverviewParamValueSchema
        },
        test: { type: 'string' },
        config: {
            type: 'object',
            properties: {
                threads: { type: 'integer' },
                repeat: { anyOf: [{ type: 'string' }, { type: 'number' }] },
                rampup: { type: 'string' }
            },
            additionalProperties: false
        },
        latency: {
            type: 'object',
            properties: {
                min: { type: 'number' },
                avg: { type: 'number' },
                med: { type: 'number' },
                max: { type: 'number' },
                p90: { type: 'number' },
                p95: { type: 'number' },
                p99: { type: 'number' }
            },
            additionalProperties: false
        },
        http: {
            type: 'object',
            properties: {
                status_codes: { type: 'object', additionalProperties: { type: 'integer' } },
                failed_requests: { type: 'integer' },
                connect_avg: { type: 'number' },
                receive_avg: { type: 'number' },
                send_avg: { type: 'number' },
                waiting_avg: { type: 'number' }
            },
            additionalProperties: false
        },
        thresholds: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    expression: { type: 'string' },
                    actual: { type: 'number' },
                    result: { type: 'string', enum: ['passed', 'failed'] }
                },
                additionalProperties: false
            }
        },
        errors: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    message: { type: 'string' },
                    count: { type: 'integer' },
                    rate: { type: 'number' }
                },
                additionalProperties: false
            }
        },
        snapshots: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    at: { type: 'integer' },
                    active_threads: { type: 'integer' },
                    requests: { type: 'integer' },
                    errors: { type: 'integer' },
                    error_delta: { type: 'integer' },
                    throughput: { type: 'number' },
                    response_time: { type: 'number' },
                    error_rate: { type: 'number' },
                    p95: { type: 'number' }
                },
                additionalProperties: false
            }
        },
        load: {
            type: 'object',
            properties: {
                tool: { type: 'string' },
                scenario: { type: 'string' },
                test: { type: 'string' },
                config: {
                    type: 'object',
                    properties: {
                        threads: { type: 'integer' },
                        repeat: { anyOf: [{ type: 'string' }, { type: 'number' }] },
                        rampup: { type: 'string' },
                        started_at: { type: 'string' },
                        finished_at: { type: 'string' }
                    },
                    additionalProperties: false
                },
                summary: {
                    type: 'object',
                    properties: {
                        iterations: { type: 'integer' },
                        requests: { type: 'integer' },
                        successes: { type: 'integer' },
                        failures: { type: 'integer' },
                        success_rate: { type: 'number' },
                        failed_rate: { type: 'number' },
                        error_rate: { type: 'number' },
                        throughput: { type: 'number' },
                        data_received: { type: 'number' },
                        data_sent: { type: 'number' }
                    },
                    additionalProperties: false
                },
                latency: {
                    type: 'object',
                    properties: {
                        min: { type: 'number' },
                        avg: { type: 'number' },
                        med: { type: 'number' },
                        max: { type: 'number' },
                        p90: { type: 'number' },
                        p95: { type: 'number' },
                        p99: { type: 'number' }
                    },
                    additionalProperties: false
                },
                http: {
                    type: 'object',
                    properties: {
                        status_codes: { type: 'object', additionalProperties: { type: 'integer' } },
                        failed_requests: { type: 'integer' },
                        connect_avg: { type: 'number' },
                        receive_avg: { type: 'number' },
                        send_avg: { type: 'number' },
                        waiting_avg: { type: 'number' }
                    },
                    additionalProperties: false
                },
                thresholds: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            name: { type: 'string' },
                            expression: { type: 'string' },
                            actual: { type: 'number' },
                            result: { type: 'string', enum: ['passed', 'failed'] }
                        },
                        additionalProperties: false
                    }
                },
                errors: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            message: { type: 'string' },
                            count: { type: 'integer' },
                            rate: { type: 'number' }
                        },
                        additionalProperties: false
                    }
                },
                series: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            timestamp: { type: 'string' },
                            active_threads: { type: 'integer' },
                            requests: { type: 'integer' },
                            errors: { type: 'integer' },
                            error_delta: { type: 'integer' },
                            throughput: { type: 'number' },
                            response_time: { type: 'number' },
                            error_rate: { type: 'number' },
                            p95: { type: 'number' }
                        },
                        additionalProperties: false
                    }
                }
            },
            additionalProperties: false
        },
        checks: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    type: { type: 'string', enum: ['suite', 'test', 'check'] },
                    file: { type: 'string' },
                    duration: { type: 'string' },
                    result: { type: 'string', enum: ['passed', 'failed', 'skipped', 'cancelled'] },
                    step: { type: 'string', enum: ['check', 'assert', 'debug'] },
                    expects: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                comparison: { type: 'string' },
                                result: { type: 'string', enum: ['passed', 'failed', 'cancelled'] },
                                actual: {},
                                expected: {},
                                status: { type: 'string' }
                            },
                            additionalProperties: false
                        }
                    },
                    failure: {
                        type: 'object',
                        properties: {
                            message: { type: 'string' },
                            actual: {},
                            expected: {},
                            operator: { type: 'string' }
                        },
                        additionalProperties: false
                    },
                    checks: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                name: { type: 'string' },
                                type: { type: 'string', enum: ['suite', 'test', 'check'] },
                                file: { type: 'string' },
                                step: { type: 'string', enum: ['check', 'assert', 'debug'] },
                                result: { type: 'string', enum: ['passed', 'failed', 'skipped', 'cancelled'] },
                                duration: { type: 'string' },
                                expects: {
                                    type: 'array',
                                    items: {
                                        type: 'object',
                                        properties: {
                                            comparison: { type: 'string' },
                                            result: { type: 'string', enum: ['passed', 'failed', 'cancelled'] },
                                            actual: {},
                                            expected: {},
                                            status: { type: 'string' }
                                        },
                                        additionalProperties: false
                                    }
                                },
                                failure: {
                                    type: 'object',
                                    properties: {
                                        message: { type: 'string' },
                                        actual: {},
                                        expected: {},
                                        operator: { type: 'string' }
                                    },
                                    additionalProperties: false
                                },
                                checks: {
                                    type: 'array',
                                    items: { type: 'object', additionalProperties: true }
                                }
                            },
                            additionalProperties: false
                        }
                    }
                },
                additionalProperties: false
            }
        },
        suites: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    file: { type: 'string' },
                    duration: { type: 'string' },
                    result: { type: 'string' },
                    tests: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                name: { type: 'string' },
                                type: { type: 'string' },
                                result: { type: 'string' },
                                duration: { type: 'string' },
                                expects: {
                                    type: 'array',
                                    items: {
                                        type: 'object',
                                        properties: {
                                            comparison: { type: 'string' },
                                            result: { type: 'string' },
                                            actual: {},
                                            expected: {},
                                            status: { type: 'string' }
                                        },
                                        additionalProperties: false
                                    }
                                },
                                failure: {
                                    type: 'object',
                                    properties: {
                                        message: { type: 'string' },
                                        actual: {},
                                        expected: {},
                                        operator: { type: 'string' }
                                    },
                                    additionalProperties: false
                                }
                            },
                            additionalProperties: false
                        }
                    }
                },
                additionalProperties: false
            }
        }
    },
    additionalProperties: false
};

export const DocSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['type'],
    properties: {
        type: { type: 'string', enum: ['doc'] },
        title: { type: 'string' },
        description: { type: 'string' },
        import: DataImportSchema,
        logo: { type: 'string' },
        sources: { type: 'array', items: { type: 'string' } },
        services: {
            type: 'array',
            items: {
                type: 'object',
                required: ['name'],
                properties: {
                    name: { type: 'string' },
                    description: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } }
                },
                additionalProperties: false
            }
        },
        html: {
            type: 'object',
            properties: {
                triable: { type: 'boolean' },
                cors_proxy: { type: 'string' }
            },
            additionalProperties: false
        },
        env: {
            type: 'object',
            additionalProperties: { type: 'string' }
        }
    },
    additionalProperties: false
};