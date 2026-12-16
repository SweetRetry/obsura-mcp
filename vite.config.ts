import { defineConfig } from "vite-plus"

const TECH_CHOICES = [
  { use: "motion", instead: ["framer-motion", "react-spring", "@react-spring/web"] },
  { use: "sonner", instead: ["react-hot-toast", "react-toastify", "notistack"] },
  {
    use: "zustand",
    instead: ["redux", "react-redux", "@reduxjs/toolkit", "jotai", "recoil", "valtio", "mobx"],
  },
  { use: "react-hook-form", instead: ["formik", "react-final-form", "@tanstack/react-form"] },
  { use: "zod", instead: ["yup", "joi", "valibot", "superstruct"] },
  { use: "dayjs", instead: ["moment", "date-fns", "luxon"] },
  {
    use: "lucide-react",
    instead: ["react-icons", "@heroicons/react", "@tabler/icons-react", "@phosphor-icons/react"],
  },
  { use: "@base-ui/react through @workspace/ui", instead: ["@radix-ui/react-*"] },
  { use: "drizzle-orm from void/db", instead: ["kysely", "@prisma/client"] },
  { use: "better-auth", instead: ["next-auth", "@auth/core", "lucia"] },
]

const singleChoice = TECH_CHOICES.map(({ use, instead }) => ({
  group: instead,
  message: `One option per concern (AGENTS.md › Tech choices): use ${use}.`,
}))

const packageExports = {
  regex: "^@workspace/[^/]+/src/|^(\\.\\./)+packages/",
  message: "Cross package boundaries only through public exports (AGENTS.md › Architecture).",
}

const serverOnly = {
  group: ["*.server"],
  message:
    "*.server modules are server-only. Reach them through a createServerFn in *.functions.ts (AGENTS.md › Architecture).",
}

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
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
      "no-restricted-imports": ["error", { patterns: [...singleChoice, packageExports] }],
      "obsura/no-comments": "error",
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
        files: ["apps/web/src/components/ui/**"],
        rules: {
          "shadcn/no-raw-colors": "off",
          "shadcn/no-inline-styles": "off",
          "shadcn/no-arbitrary-values": "off",
        },
      },
      {
        files: ["apps/web/src/components/**", "apps/web/src/lib/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...singleChoice, packageExports, serverOnly] },
          ],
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
