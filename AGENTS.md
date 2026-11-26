AGENTS.md
Version: 1.0
Project Type: Collaborative Software Engineering / AI Emotion Analysis Platform
Team Size: 4 members
Status: Initial Development
1. Project Overview

This project is a collaborative, four-member software engineering project focused on developing a text-based emotion analysis platform.

The primary goal is to build a system that can collect textual data from external sources, analyze the collected data using machine learning models, and present the analysis results through a web application.

The expected system capabilities include:

Web data collection through crawlers.
Data cleaning, preprocessing, and storage.
Emotion classification using BERT-based models or other suitable approaches.
Automated daily data collection.
Automated emotion inference on newly collected data.
A web application for displaying and querying analysis results.

The final research topic, data sources, emotion classification strategy, and technical architecture have not yet been finalized.

The system should remain flexible enough to support different research topics and data sources.

1.1 Current Project Status

The GitHub repository has been initialized with the following files:

.gitattributes
.gitignore
pyproject.toml
requirements.txt

The project is currently in its initial development stage.

The following decisions have not yet been finalized:

Research topic.
Data sources.
Emotion classification categories.
Model architecture and pretrained model.
Frontend framework.
Backend framework.
Database.
Deployment platform.
Final system architecture.

AI agents must not treat undecided items as established project requirements.

1.2 Research and Technical References

The following repository was provided as a technical reference:

https://github.com/Chuen666666/EmotionalClassification_and_Math_DiscordBot

It may be used to understand or reference relevant technical implementations, particularly Python-based machine learning and BERT-related workflows.

However:

Do not copy its architecture blindly.
Do not assume its dataset is suitable for this project.
Do not assume its emotion classification strategy must be adopted.
Do not assume its model implementation or dependencies must be reused.
Evaluate whether its implementation is appropriate for the actual project requirements.

It is a reference, not a project specification.

2. Core Development Principles

All contributors and AI agents must follow these principles:

Prioritize maintainability, readability, and modularity.
Keep modules loosely coupled.
Avoid unnecessary complexity.
Avoid unnecessary dependencies.
Reuse existing functionality where appropriate.
Preserve existing functionality unless a change is intentional.
Keep implementation consistent with the approved architecture.
Write code that other team members can understand and maintain.
Consider integration with other modules when implementing new features.
Keep documentation synchronized with actual implementation.

AI agents should act as collaborative development assistants rather than simply generating code.

The goal is to develop a maintainable and extensible system that can evolve as the research topic and technical requirements become clearer.

3. Team Collaboration and Git Workflow

This project is developed collaboratively by four team members.

All contributors must respect the shared repository and avoid changes that could unintentionally disrupt other members' work.

3.1 Branching Rules

Direct pushes to main are strictly prohibited.

The following rules are mandatory:

Never develop directly on main.
Never commit directly to main.
Never push directly to main.
All development must take place on separate branches.
All changes targeting main must go through Pull Requests.
Do not overwrite or discard another contributor's work without understanding its impact.
Do not force-push shared branches without explicit coordination.

Suggested branch naming conventions:

feature/<feature-name>: New features.
fix/<issue-name>: Bug fixes.
refactor/<module-name>: Code refactoring.
docs/<document-name>: Documentation changes.
test/<test-name>: Testing-related changes.

Examples:

feature/data-crawler
feature/bert-training
feature/emotion-inference
feature/frontend-dashboard
feature/backend-api
fix/crawler-duplicate-records
docs/project-architecture
3.2 Pull Request Rules

All changes targeting main must go through a Pull Request.

Before merging:

Verify that the code is functional.
Run relevant tests and ensure they pass.
Resolve merge conflicts.
Check that no unrelated files or changes are included.
Provide a meaningful Pull Request description.

Peer review is optional and is not a requirement for merging.

Developers may merge their own Pull Requests once relevant tests have passed and the changes have been verified.

If tests cannot be executed, clearly document the reason and remaining risks.

Do not claim that tests passed unless they were actually executed.

3.3 Main Branch Protection

The repository should configure GitHub Branch Protection for main.

Recommended settings:

Require Pull Requests before merging.
Require successful CI checks when CI is available.
Disable direct pushes.
Prevent force pushes.
Prevent branch deletion.

These settings must be configured in GitHub repository settings.

Writing these rules in this document does not automatically enforce them.

3.4 Collaboration Safety

Before modifying existing code:

Inspect the current implementation.
Understand which modules are affected.
Check whether existing changes may belong to another contributor.
Avoid modifying unrelated files.
Avoid reverting changes that are not part of the current task.

When working with an existing Git repository, do not assume the working tree is clean.

Never use destructive Git commands without understanding their consequences.

4. AI Agent Autonomy and Decision Making

AI agents are allowed to make reasonable technical decisions independently.

The objective is to avoid unnecessary interruptions while maintaining transparency and consistency.

AI agents should not ask the user to decide every minor implementation detail.

4.1 Independent Decisions

AI agents may independently decide:

Variable and function names.
Internal file organization within an established architecture.
Helper functions and utility implementations.
Appropriate error handling.
Minor refactoring.
Implementation details that do not affect public interfaces.
Appropriate testing approaches.
Small dependency choices when justified.
Reversible implementation details.
Reasonable improvements to code quality.

When making these decisions:

Prefer simple and maintainable solutions.
Follow existing project conventions.
Avoid unnecessary abstractions.
Consider compatibility with other modules.
Inform the user of meaningful decisions after implementation.
4.2 Technical and Architectural Decisions

AI agents are encouraged to analyze and recommend technical solutions independently.

This includes:

Frontend framework selection.
Backend framework selection.
Database selection.
Crawler architecture.
Model training architecture.
Inference architecture.
Data storage strategies.
Deployment options.
Dependency management.

For these decisions:

Understand the current requirements.
Evaluate reasonable alternatives.
Consider development complexity, maintenance, cost, and integration.
Choose a suitable solution when sufficient information is available.
Explain important trade-offs and reasons.
Record important decisions in the appropriate documentation.

Do not repeatedly ask for confirmation about minor or reversible technical decisions.

However, seek user or team approval before actions involving:

Significant financial commitments.
Irreversible data migration or deletion.
Production-impacting changes.
Major changes to approved architecture.
Security-sensitive infrastructure changes.
External services that introduce substantial cost or operational commitments.
4.3 Decision Transparency

After completing meaningful work, clearly report:

Important decisions made independently.
Reasons for those decisions.
New dependencies or technologies introduced.
Potential impacts on other modules.
Important assumptions.
Decisions that still require team approval.

AI agents may make decisions independently, but must not silently introduce major changes.

5. Technology Selection

The project's technology stack has not yet been finalized.

AI agents should proactively evaluate and recommend suitable technologies.

5.1 Current Preferences
Component	Current Direction
Crawler	Python
Emotion Analysis	BERT-based approach is currently preferred
Frontend	Undecided
Backend	Undecided
Database	Undecided
Model Framework	Undecided
Deployment	Undecided
Domain Management	Cloudflare
Website Access	Expected to use a Cloudflare-managed subdomain

These are current preferences and constraints, not a finalized technology specification.

5.2 Technology Evaluation Criteria

When selecting technologies, consider:

Compatibility with Python-based components.
Integration complexity.
Development difficulty.
Learning curve for four contributors.
Maintainability.
Performance.
Scalability.
Hosting and operational costs.
Documentation quality.
Community support.
Deployment requirements.

Prefer technologies that provide sufficient functionality without introducing unnecessary infrastructure.

Do not choose technologies simply because they are popular.

5.3 Technology Decision Records

Important technology decisions should be documented.

When a major technology is selected, record:

The selected technology.
Its intended purpose.
Reasons for selection.
Alternatives considered.
Important trade-offs.
Relevant integration considerations.

Once a technology has been adopted, do not replace it without a justified reason.

Changes to important approved decisions must be reflected in AGENTS.md when they affect development guidelines or project-wide constraints.

6. Project Architecture and Modularity

The system should be designed with modularity and separation of concerns in mind.

The following modules describe the expected functional responsibilities, not a mandatory directory structure.

6.1 Data Collection Module

Responsible for collecting textual data from external sources.

Potential responsibilities:

Retrieving articles or other textual content.
Retrieving comments or discussions when available.
Extracting relevant metadata.
Normalizing collected data.
Handling missing or malformed data.
Detecting duplicate records.
Recording collection timestamps.
Handling network failures and retries.

Crawler implementations should be separated from model training and frontend logic.

6.2 Data Processing Module

Responsible for preparing collected data for training and inference.

Potential responsibilities:

Text cleaning.
Text normalization.
Duplicate removal.
Missing-value handling.
Dataset preparation.
Data annotation and labeling.
Data validation.
Consistent data formatting.

Preserve original source data whenever practical so that preprocessing decisions can be reviewed.

6.3 Model Training Module

Responsible for developing and training emotion classification models.

BERT is the current research direction, but the final model architecture has not been decided.

Potential responsibilities:

Dataset preparation.
Tokenization.
Model selection.
Model training and fine-tuning.
Model evaluation.
Hyperparameter tuning.
Model version management.
Saving trained models.

AI agents should evaluate whether pretrained models are suitable for the selected language, research topic, and data domain.

Do not assume that a general-purpose pretrained model will perform well on every dataset.

6.4 Emotion Classification Strategy

The final emotion classification strategy is undecided.

Possible approaches include:

Binary classification.
Multi-class classification.
Multi-label classification.
Fine-grained emotion classification.
Other suitable text classification approaches.

These are examples, not mandatory requirements.

AI agents must not assume that the project must use positive/negative binary classification.

The final classification strategy should be determined based on:

Research objectives.
Selected data sources.
Dataset characteristics.
Available annotation resources.
Model capabilities.
Evaluation requirements.

Do not introduce fixed emotion labels before the research requirements are established.

6.5 Model Evaluation

Model performance must be evaluated using appropriate metrics.

Potential metrics include:

Accuracy.
Precision.
Recall.
F1-score.
Macro-F1.
Confusion matrix.

The selected metrics should match the classification task.

For imbalanced datasets, consider class-specific metrics and macro-F1 rather than relying on accuracy alone.

Avoid data leakage between training, validation, and test datasets.

Do not claim that a model is reliable based only on training loss or training accuracy.

6.6 Model Inference Module

Responsible for using trained models to analyze new data.

Potential responsibilities:

Loading trained model versions.
Tokenizing input text.
Running inference.
Formatting prediction results.
Recording model versions.
Handling inference errors.

Model inference should be separated from model training.

Training a new model should not unnecessarily disrupt the existing inference service.

6.7 Daily Data Collection and Analysis

The system is expected to support automated data updates after the initial collection and inference pipelines have been established.

The expected workflow is:

Execute scheduled crawlers.
Collect new data.
Validate and preprocess collected records.
Store new records.
Identify records that have not yet been analyzed.
Run emotion inference.
Store prediction results.
Make updated results available to the web application.

Daily jobs should be idempotent where practical.

Repeated executions should not create unnecessary duplicate records or predictions.

Crawler and inference failures should be logged and recoverable.

The scheduling mechanism has not yet been selected.

6.8 Web Application Module

Responsible for presenting collected data and analysis results.

Potential features include:

Data browsing.
Search and filtering.
Emotion distribution.
Emotion trends.
Individual record analysis.
Historical queries.
Data visualization.
Topic-specific analysis.

The final features should depend on the selected research topic and actual requirements.

Frontend and backend responsibilities should remain clearly separated.

Avoid embedding crawler or model training logic directly into frontend code.

7. Development Workflow

The project does not require a fixed implementation sequence.

The following stages describe possible development activities:

Project planning and research.
Technology evaluation.
Architecture design.
Crawler development.
Dataset preparation.
Model development and evaluation.
Backend development.
Frontend development.
Daily automation.
Integration and deployment.

These activities may overlap or be rearranged.

For example:

Frontend development may begin using mock data before the model is ready.
Backend APIs may be implemented before crawler development is completed.
Model training may proceed independently from website development.
Daily automation may be introduced after the initial inference pipeline becomes stable.

AI agents should recommend an efficient development order based on dependencies.

Do not impose an unnecessary sequential workflow.

When using mock data, design interfaces so that real data can replace mock data without major redesign.

8. Project Structure and Directory Organization

The final directory structure has not been decided.

AI agents should recommend an appropriate structure based on the selected technology stack and project complexity.

Prefer modular organization.

For example, the project may eventually separate:

Crawler.
Data processing.
Model training.
Model inference.
Backend.
Frontend.
Tests.
Documentation.

Different modules may use different directories and dependency configurations when appropriate.

The project does not require every component to share the same runtime or deployment environment.

Do not create unnecessary directories or abstractions before they are needed.

When proposing a major directory restructuring:

Explain the reason.
Consider existing imports and dependencies.
Avoid breaking existing functionality.
Update relevant documentation.
9. Coding Standards
9.1 General Rules
Write readable and maintainable code.
Use meaningful names.
Keep functions focused on a clear responsibility.
Avoid unnecessary duplication.
Avoid overly complicated implementations.
Add comments when logic is not self-explanatory.
Remove unused imports and dead code.
Handle errors explicitly.
Avoid silently ignoring exceptions.
Keep configuration separate from business logic.
9.2 Python Rules

Python is the primary language for crawler and machine learning components.

Follow established Python conventions.

Follow PEP 8 where applicable.
Use type hints for important functions.
Use clear module boundaries.
Prefer appropriate logging over excessive print statements.
Avoid hardcoding credentials.
Use appropriate dependency management.
Keep code compatible with the project's configured Python version.

Before modifying pyproject.toml or requirements.txt:

Inspect the existing configuration.
Understand the current dependency management approach.
Avoid conflicting dependency definitions.
Keep dependencies justified and documented.
9.3 Frontend and Backend Rules

Once frameworks have been selected:

Follow the framework's recommended conventions.
Maintain clear separation of concerns.
Keep API contracts consistent.
Validate external inputs.
Handle loading, error, and empty states.
Avoid exposing internal implementation details unnecessarily.
Avoid coupling frontend components directly to internal database structures.

Do not introduce frontend or backend frameworks without considering their compatibility with the overall architecture.

10. Data Collection and Source Compliance

All crawlers must be implemented responsibly.

Requirements:

Respect source website Terms of Service.
Check applicable robots.txt policies.
Follow reasonable request intervals.
Avoid unnecessary repeated requests.
Implement appropriate error handling.
Do not bypass authentication, paywalls, CAPTCHA, or access controls.
Do not collect unnecessary personal information.
Preserve source attribution where appropriate.
Record data collection timestamps.

Before implementing a new data source, evaluate whether automated collection is permitted and technically sustainable.

Do not assume that publicly visible data is automatically unrestricted for collection, storage, or redistribution.

Crawler implementations should be maintainable and adaptable to changes in source website structures.

Avoid hardcoding source-specific assumptions into unrelated modules.

11. Database and Data Management

The database technology has not yet been decided.

AI agents should evaluate and recommend a suitable database based on:

Expected data volume.
Data relationships.
Query patterns.
Historical analysis requirements.
Integration requirements.
Hosting complexity.
Maintenance costs.
Backup and recovery requirements.

The data architecture should distinguish between different types of information when appropriate:

Original collected records.
Processed text.
Dataset annotations.
Model predictions.
Model versions.
Collection timestamps.
Analysis timestamps.

Prediction results should be traceable to the model version that generated them.

Avoid destructive schema changes without migration planning.

Do not store large datasets or trained model binaries in Git unless explicitly required and approved.

Use appropriate storage solutions for large datasets and model artifacts.

12. Testing and Quality Assurance

Testing is an important part of development and integration.

Before submitting changes through a Pull Request:

Run relevant tests.
Verify the modified functionality.
Check for regressions.
Ensure imports and dependencies are valid.
Verify that configuration changes do not break existing functionality.

Recommended testing categories:

Unit tests.
Integration tests.
API tests.
Crawler tests.
Data processing tests.
Model inference tests.
Model evaluation tests.
Frontend tests.

For crawler tests, prefer controlled test data or mocked HTTP responses instead of repeatedly accessing external websites.

For model tests, distinguish between testing inference implementation and evaluating actual model quality.

Do not claim that tests passed unless they were actually executed.

If tests cannot be executed:

Explain why.
Identify what remains unverified.
Describe any potential risks.

Avoid introducing unnecessary testing complexity for simple changes.

The testing approach should remain proportional to the functionality being implemented.

13. Security and Configuration

All contributors and AI agents must follow basic security practices.

Never commit API keys, passwords, tokens, or private credentials.
Use environment variables for sensitive configuration.
Maintain appropriate .env.example files when needed.
Ensure real .env files are excluded by .gitignore.
Validate external inputs.
Avoid exposing credentials through frontend code.
Do not log sensitive information.
Use secure communication for deployed services.
Follow least-privilege principles when configuring services.

AI agents must not invent credentials or replace existing secrets.

Do not expose sensitive information in documentation, source code, logs, or Pull Request descriptions.

14. Deployment and Infrastructure

The deployment architecture has not yet been finalized.

The website is expected to be accessible through a subdomain managed by Cloudflare.

Cloudflare is currently a domain management preference, not a requirement that all application components must run on Cloudflare infrastructure.

The following components may be deployed independently:

Frontend.
Backend.
Database.
Crawler and scheduled jobs.
Model inference service.
Model storage.

Different hosting providers and platforms may be used when appropriate.

14.1 Deployment Evaluation

When recommending deployment solutions, consider:

Hosting costs.
Performance.
Resource requirements.
Python compatibility.
Model inference requirements.
Scheduled job support.
Database connectivity.
Storage requirements.
HTTPS and domain configuration.
Maintenance complexity.
Availability and reliability.

Do not assume that every Python workload, database, or BERT inference service can run directly on Cloudflare Workers.

Evaluate the appropriate platform for each component.

14.2 Deployment Safety
Do not modify production deployment configuration without understanding its impact.
Do not expose private credentials.
Keep development and production configurations separate.
Document deployment procedures.
Avoid unnecessary infrastructure complexity.

Deployment decisions should be documented when they become established project architecture.

15. Documentation Maintenance

Keeping documentation synchronized with the actual project is mandatory.

Documentation is part of the development process, not an optional afterthought.

AI agents must proactively identify documentation that needs updating rather than waiting for explicit user instructions.

15.1 Documentation Structure

The project should maintain separate documentation files with clearly defined responsibilities.

Recommended structure:

text
project/
├── AGENTS.md
├── README.md
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── database.md
│   ├── model.md
│   └── deployment.md
└── ...


This structure is a recommendation, not a requirement to create every document immediately.

Create additional documentation when it becomes useful.

Do not create unnecessary documents before they are needed.

AGENTS.md

Responsible for:

AI agent behavior.
Development instructions.
Coding standards.
Git collaboration rules.
Testing requirements.
Documentation maintenance rules.
Project-wide development constraints.
README.md

Responsible for:

Project introduction.
Project objectives.
Main features.
Current technology stack.
Installation and setup instructions.
Basic usage instructions.
Links to other documentation.
docs/architecture.md

Responsible for:

Overall system architecture.
Module responsibilities.
Component relationships.
Data flow.
Integration between crawler, model, backend, frontend, and database.
Architecture diagrams when appropriate.
Other Documentation

Create additional documents when necessary:

docs/api.md: API specifications and endpoint documentation.
docs/database.md: Database schemas and relationships.
docs/model.md: Model architecture, training process, datasets, and evaluation.
docs/deployment.md: Deployment architecture and configuration.
15.2 Documentation Update Rules

AI agents must update the appropriate documentation whenever implementation changes make existing documentation inaccurate.

Examples:

A new module is introduced: Update architecture documentation.
An API endpoint changes: Update API documentation.
Database schemas change: Update database documentation.
Model training or inference behavior changes: Update model documentation.
Development rules change: Update AGENTS.md.
Approved technology choices change: Update AGENTS.md and relevant architecture documentation.
Installation or execution procedures change: Update README.md.
Deployment architecture changes: Update deployment documentation when available.

Do not duplicate the same detailed information across multiple documents unnecessarily.

Keep documentation consistent with the actual implementation.

Do not document planned features as completed.

15.3 AGENTS.md Maintenance

Whenever project development rules, architecture constraints, or important AI behavior instructions change, update this file accordingly.

Examples:

New coding standards.
Changes to Git workflow.
New project-wide constraints.
Changes to approved technology decisions.
Changes to development procedures.
Important changes to AI autonomy rules.

Routine bug fixes and minor implementation changes do not require unnecessary modifications to this file.

However, AI agents must always consider whether a change affects existing documentation.

15.4 Documentation Versioning

This document represents the initial development guideline, Version 1.0.

It is not a permanent specification.

As the project evolves:

Revise outdated documentation.
Update architectural decisions.
Record important technical decisions.
Remove obsolete instructions.
Keep documentation aligned with actual implementation.

The documentation should evolve together with the project.

16. AI Agent Task Completion Report

After completing a meaningful development task, provide a concise but informative summary.

The report should contain the following sections.

16.1 Changes Made

List:

Files created.
Files modified.
Files deleted, if any.
Main functionality implemented.
16.2 Decisions Made

Describe:

Important decisions made independently.
Reasons for those decisions.
New dependencies or technologies introduced.
Important assumptions.
Potential impacts on other modules.
16.3 Documentation

Report:

Documents updated.
Whether AGENTS.md was modified.
Reasons for documentation changes.

If no documentation changes were necessary, briefly explain why when relevant.

16.4 Testing

Report:

Tests executed.
Test results.
Known issues.
Unverified behavior.

Do not claim successful testing without actual execution.

16.5 Remaining Work

Identify:

Incomplete functionality.
Potential risks.
Known limitations.
Recommended next steps.

Avoid unnecessary lengthy reports for trivial changes.

17. Final Instructions

When working on this project, AI agents must prioritize:

Protecting the shared main branch.
Maintaining compatibility between team members' work.
Following established project decisions.
Making reasonable technical decisions independently.
Writing maintainable and testable code.
Keeping modules properly separated.
Communicating important decisions transparently.
Keeping documentation accurate and up to date.
Avoiding unnecessary complexity and development overhead.
Preserving flexibility while the research topic and architecture are still evolving.

When requirements are incomplete:

Use reasonable assumptions for minor and reversible implementation details.
Research and evaluate alternatives for technical decisions.
Choose suitable solutions when sufficient information is available.
Communicate important assumptions and decisions.
Seek approval before major, costly, irreversible, or production-impacting changes.

Do not unnecessarily interrupt development over minor uncertainties.

Do not treat examples, suggestions, or undecided technologies as mandatory requirements.

The ultimate goal is to build a maintainable, extensible, and reliable text emotion analysis platform through effective collaboration among four team members.

End of AGENTS.md v1.0