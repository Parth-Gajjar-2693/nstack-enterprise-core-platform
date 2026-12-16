import nx from "@nx/eslint-plugin";

const eslintConfig = [
    ...nx.configs["flat/base"],
    ...nx.configs["flat/typescript"],
    ...nx.configs["flat/javascript"],
    {
      "ignores": [
        "**/dist",
        "**/out-tsc",
        "**/vite.config.*.timestamp*"
      ]
    },
    {
        files: [
            "**/*.ts",
            "**/*.tsx",
            "**/*.js",
            "**/*.jsx"
        ],
        rules: {
            "@nx/enforce-module-boundaries": [
                "error",
                {
                    enforceBuildableLibDependency: true,
                    allow: [
                        "^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$"
                    ],
                    depConstraints: [
                        {
                            sourceTag: "scope:backend",
                            onlyDependOnLibsWithTags: ["scope:backend"]
                        },
                        {
                            sourceTag: "scope:frontend",
                            onlyDependOnLibsWithTags: ["scope:frontend"]
                        },
                        {
                            sourceTag: "type:app",
                            onlyDependOnLibsWithTags: ["type:feature", "type:engine", "type:ui", "type:core"]
                        },
                        {
                            sourceTag: "type:feature",
                            onlyDependOnLibsWithTags: ["type:ui", "type:core"]
                        },
                        {
                            sourceTag: "type:engine",
                            onlyDependOnLibsWithTags: ["type:ui", "type:core"]
                        },
                        {
                            sourceTag: "type:ui",
                            onlyDependOnLibsWithTags: ["type:core"]
                        },
                        {
                            sourceTag: "type:core",
                            onlyDependOnLibsWithTags: ["type:core"]
                        }
                    ]
                }
            ]
        }
    },
    {
        files: [
            "**/*.ts",
            "**/*.tsx",
            "**/*.cts",
            "**/*.mts",
            "**/*.js",
            "**/*.jsx",
            "**/*.cjs",
            "**/*.mjs"
        ],
        // Override or add rules here
        rules: {}
    }
];

export default eslintConfig;
