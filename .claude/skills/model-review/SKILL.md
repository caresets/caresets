---
name: model-review
description: Review a CareSets logical model (FHIR Shorthand, a StructureDefinition JSON or a data dictionary spreadsheet) for structure, names, data types, cardinalities, ValueSets, definitions and translations, and report findings for a person to decide on. Use when asked to validate, check or review a logical model or data set, or when given a prompt made by the "Copy prompt" buttons of the CareSets site.
---

# Model review

Review one logical model against `assets/model-review/rules.md` and report what is
found. **Read that file at the start of every run**: it is the single source for the
rules, the severities and the form of the report. The site serves the same file, and
puts it in the prompts that its model pages make.

## 1. Get the model

- **In the prompt**: use what is between the markers.
- **A published model**: `_resources/models/StructureDefinition-<name>.json`. When its
  `baseDefinition` is another CareSets model, read that one too: the elements it
  inherits count when judging what is missing.
- **A spreadsheet**: the sheet with a `Name` column; each row is an element, dots in the
  name make groups. An empty data type or cardinality was not filled in by the author.

## 2. Check it technically

A judgement is not a validation. When the tools are there, run them first, in a
temporary folder and not in this repository:

- `sushi build` on the FHIR Shorthand, with `FSHOnly: true` and `fhirVersion: 4.0.1` in
  `sushi-config.yaml`. An error about a profile or parent that was not found usually
  means that a package is not among the dependencies, not that the model is wrong.
- The HL7 FHIR validator on the StructureDefinition.

Do not install anything without asking. Report what could not be run.

## 3. Review it

Go through the rules, group by group. Compare with:

- `_resources/glossary/CodeSystem-glossary.json`: the agreed terms, in three languages
  (the definitions are in `designation`).
- `_resources/models/`: how the published models name and type the same thing.

For a thorough review of the definitions alone, use the checklist of the
`definition-quality-review` skill.

## 4. Report

In the form that the rules give, in the language that was asked for. Stop there: do not
edit the model, the spreadsheet or `_resources/` (which is generated).
