# Remote

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.4.

## Risk table API (remote data)

The app can load `RiskTablePageConfig` from a REST API instead of the embedded mock.

- **Localhost** (`http://localhost:…` or `127.0.0.1`): `environment.ts` defaults `riskTableApiBaseUrl` to `http://localhost:4100` so the request still runs when the remote MFE is built without `environment.development.ts` replacement (e.g. native federation host). Start the API: `npm run start:api` (see `../api-server/README.md`).
- **Development build** with file replacement: `environment.development.ts` also sets the same URL and `production: false`.
- **Deployed production** (real hostname): default base URL is empty → embedded mock unless you set `riskTableApiBaseUrl` in your prod env file.

Optional query size: `riskTableApiDefaultMainRows` is sent as the `mainRows` query parameter when the app loads from the API.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
