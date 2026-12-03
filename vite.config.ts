import { defineConfig } from "vite-plus"

export default defineConfig({
  fmt: {
    semi: false,
    printWidth: 100,
    trailingComma: "es5",
    sortPackageJson: true,
    ignorePatterns: [
      "**/routeTree.gen.ts",
      "**/db/migrations/**",
      "packages/ui/src/components/**",
      "pnpm-lock.yaml",
      ".agents/skills/void/**",
      ".agents/skills/sweet-mode/**",
    ],
  },
  lint: {
    options: {
      reportUnusedDisableDirectives: "error",
      respectEslintDisableDirectives: false,
    },
    plugins: ["typescript", "react", "jsx-a11y", "import"],
    jsPlugins: ["@shadcn/lint", "./scripts/lint-no-comments.js"],
    settings: {
      shadcn: {
        note: "Component appearance belongs to packages/ui variants (AGENTS.md › Architecture).",
        componentImports: ["^@workspace/ui/components"],
      },
    },
    rules: {
      "no-unused-vars": ["warn", { ignoreRestSiblings: true }],
      "obscura/no-comments": "error",
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            {
              pattern:
                "^(?:Card|CardHeader|CardContent|CardFooter|DialogContent|DialogHeader|DialogFooter|AlertDialogContent|AlertDialogHeader|AlertDialogFooter|SheetContent|SheetHeader|SheetFooter|DrawerContent|DrawerHeader|DrawerFooter|PopoverContent|HoverCardContent|TabsContent|AccordionContent|CollapsibleContent|ScrollArea|ResizablePanel|SidebarContent|SidebarHeader|SidebarFooter|SidebarGroup|SidebarGroupContent|FormItem|Field|FieldGroup|FieldSet|Alert)$",
              allow: ["layout", "spacing", "rounded"],
            },
            {
              pattern:
                "^(?:CardTitle|CardDescription|DialogTitle|DialogDescription|AlertDialogTitle|AlertDialogDescription|SheetTitle|SheetDescription|DrawerTitle|DrawerDescription|AlertTitle|AlertDescription|TableHead|TableCell|TableCaption|FormLabel|FormDescription|FieldLabel|FieldDescription|FieldLegend)$",
              allow: ["layout", "spacing", "typography"],
            },
          ],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-inline-styles": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
    },
    overrides: [
      {
        files: ["apps/web/src/components/{agents,scroll-rail,ui}/**"],
        rules: {
          "shadcn/no-raw-colors": "off",
          "shadcn/no-inline-styles": "off",
          "shadcn/no-arbitrary-values": "off",
        },
      },
      {
        files: ["packages/ui/test/utils.test.ts"],
        rules: {
          "shadcn/no-arbitrary-values": "off",
        },
      },
    ],
    ignorePatterns: [
      "packages/ui/src/components/**",
      "**/routeTree.gen.ts",
      "**/.void/**",
      ".agents/skills/sweet-mode/**",
    ],
  },
  test: {
    projects: ["apps/*", "packages/*"],
  },
})
