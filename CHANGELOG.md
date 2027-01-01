# Changelog

## [0.8.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.8.0...bpmn-js-my-extension-v0.8.1) (2026-12-31)


### Bug Fixes

* drop the lint plugin from the main package and check all peers ([#170](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/170)) ([359ed4c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/359ed4c2297ae7c14b74c72f1c923ffa0cc2bf98))
* keep data without a type when an element is copied or changed ([#173](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/173)) ([359ed4c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/359ed4c2297ae7c14b74c72f1c923ffa0cc2bf98))

## [0.8.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.7.1...bpmn-js-my-extension-v0.8.0) (2026-12-27)


### Features

* stop a release candidate that Release Please counted on by itself ([#134](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/134)) ([bb5d7bb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/bb5d7bb3e64a628bd39776bc99e722f5c6d752d0))


### Bug Fixes

* open the field of a finding in the properties panel ([#130](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/130)) ([bb5d7bb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/bb5d7bb3e64a628bd39776bc99e722f5c6d752d0))

## [0.7.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.7.0...bpmn-js-my-extension-v0.7.1) (2026-12-24)


### Bug Fixes

* rename the GitHub Packages switch to GH_PACKAGES_PUBLISH and fail pack on a tag of another version ([#119](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/119)) ([dd0a079](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/dd0a079c931309b80c30728983f935cb5e87ec57))

## [0.7.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.6.0...bpmn-js-my-extension-v0.7.0) (2026-12-24)


### Features

* release a package from a workspace path, and check the gate by its contract ([#116](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/116)) ([b54cd9b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/b54cd9b6146afafbaf849a39962b9d56bcdb8211))

## [0.6.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.5.0...bpmn-js-my-extension-v0.6.0) (2026-12-24)


### Features

* test the properties panel in a real modeler ([#113](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/113)) ([1fdc1b2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/1fdc1b2be2b76de8e4875fababd571cc1ac30cb3))

## [0.5.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.4.0...bpmn-js-my-extension-v0.5.0) (2026-12-24)


### Features

* limit work on the repository to Node.js 22 and 24, and extend the README skeleton ([#108](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/108)) ([9f91847](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/9f918479f1d1759a268384ce10b17f6c8cdeabbb))

## [0.4.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.3.0...bpmn-js-my-extension-v0.4.0) (2026-12-24)


### Features

* **demo:** show lint findings and import warnings with bpm-plus-diagnostics ([#103](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/103)) ([3fcc7c2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/3fcc7c21dee30822d5e4220ff040746e6c1dd4fb))

## [0.3.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.2.0...bpmn-js-my-extension-v0.3.0) (2026-12-23)


### Features

* add release:changes and release:sync for the way from dev to main ([#95](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/95)) ([8576429](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/8576429e92a93fbef085cf79495df238e53ee720))


### Bug Fixes

* correct the update guide and stop the release commands where they do not fit ([#100](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/100)) ([8576429](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/8576429e92a93fbef085cf79495df238e53ee720))

## [0.2.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/compare/bpmn-js-my-extension-v0.1.0...bpmn-js-my-extension-v0.2.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* deep imports such as bpmn-js-my-extension/extension/src/index.js now fail with ERR_PACKAGE_PATH_NOT_EXPORTED; import the exported paths instead. The properties-panel group is no longer part of the main module; add bpmn-js-my-extension/properties-panel to additionalModules to get it.
* engines.node is now >=22.12 (was >=22). Node 22.0-22.11 are no longer supported.

### Features

* add a README skeleton and check what is left of the template ([#92](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/92)) ([c29f449](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/c29f449e81970b5edbbeac8ce9588bac04e0a282))
* add package entry points and a separate properties-panel export ([#66](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/66)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* add template:status, template:update and a weekly check for template changes ([#93](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/93)) ([c29f449](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/c29f449e81970b5edbbeac8ce9588bac04e0a282))
* **lint:** report myext data that bpmn-moddle leaves untyped ([#70](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/70)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **release:** publish to npmjs.com and GitHub Packages, checked in the gate ([#89](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/89)) ([c29f449](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/c29f449e81970b5edbbeac8ce9588bac04e0a282))
* split the template guide out of the README and add version:reset ([#91](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/91)) ([c29f449](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/c29f449e81970b5edbbeac8ce9588bac04e0a282))


### Bug Fixes

* add repository field for npm provenance and opt-in trusted publishing ([#77](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/77)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* add root devDependencies for peers, raise properties-panel floor ([#58](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/58)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **extension:** make each properties-panel edit one undo step ([#57](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/57)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **lint:** publish bpmnlint-plugin-myext as its own package ([#72](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/72)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **lint:** reject blank categories and give each annotation its own report ([#63](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/63)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* move demo to Vite 8 and require Node &gt;=22.12 ([#50](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/50)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* name the copyright holder in LICENSE ([#49](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/49)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **release:** keep a created release publishable when Release Please fails after tagging ([#90](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/90)) ([c29f449](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/c29f449e81970b5edbbeac8ce9588bac04e0a282))
* **tools:** build the demo and syntax-check extension/src in validate ([#59](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/59)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** check extra-files paths, add a complete rename checklist ([#85](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/85)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** check that each negative fixture fails at exactly its own lint rule ([#82](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/82)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** enforce the documented packaging rules on both packages ([#81](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/81)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** fail checks that would pass on no diagrams or no extension data ([#80](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/80)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** fail validate when the release version differs between files ([#75](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/75)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** let the diagram checks run on the files you name ([#86](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/86)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** make npm run validate the full CI gate ([#55](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/55)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** make the round-trip fail on lost or coerced extension data ([#68](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/68)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** make xsd:ext reject undeclared extension names ([#74](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/74)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** run moddle-to-xsd CLI when invoked via a symlinked path ([#51](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/51)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* **tools:** stop moddle-to-xsd from emitting wrong or uncompilable XSD silently ([#60](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/60)) ([7628ee1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/7628ee12c7a9a108b5ac90f7d956e2d1dbf30998))
* upgrade bpmn-moddle to v10 and dedupe bpmn-io packages in demo build ([#44](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/44)) ([0a04bda](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/commit/0a04bda1c704b7f9ce391501dc5ff5a67ea6b283)), refs [#3](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/3) [#4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues/4)
