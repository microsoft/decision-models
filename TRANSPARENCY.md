# Transparency documentation: decision-models

## Overview

Decision-models is a collection of sandboxed demonstration code and resources for Microsoft decision models. It
includes local playgrounds, example applications, and reusable agent skills that show how to use a decision model
in an application. It does not contain the models themselves.

For the model, see the
[Microsoft-Decision-1.1 documentation](https://learn.microsoft.com/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision) or [Microsoft Decision 1.1 model card](https://aka.ms/decision-1.1)

### What can decision-models do

This repo was created to help developers learn how to use a decision model. The demos show how to
describe the thing being judged, ask focused questions about it (yes/no, multiple choice, or a score), read
the probabilities the model returns, and let ordinary code decide what to do with them. Typical demos route
requests, classify text or images, grade output, or gate a proposed action.

The demos run on the user's own computer, and use small fictional, synthetic, or openly licensed sample data, working
against simulated systems rather than real ones.

### Intended uses

Decision-models is best suited for learning and quick prototyping: trying out question wording, options and
thresholds on sample inputs, with your own Microsoft Foundry deployment, before building your own application.

It is being shared with the developer and research community to show how decision models can be used
and to foster further work in this area. It is intended to be used by developers who are independently capable
of evaluating the quality of outputs before acting on them.

### Out-of-scope uses

The code in this repo is not developed for use as production code or as a hosted service. The demos are examples, not
finished components: their local servers have no authentication and should not be exposed over a network or tunnel. A demo that gates, filters, or reviews something is an illustration, not a security or safety control.

Demos should not be pointed at real systems, accounts, or personal data. Demos that touch areas such as health,
security, or finance illustrate the technique only and are not advice in those areas.

We do not recommend using sample code from decision-models in commercial or real-world applications without further testing and
development. It is being released for demonstration and research purposes only.

Decision-models was not designed or evaluated for all possible downstream purposes. Developers should consider its
inherent limitations as they select use cases, and evaluate and mitigate for accuracy, safety, and fairness concerns
specific to each intended downstream use.

Without further testing and development, decision-models should not be used in sensitive domains where inaccurate
outputs could suggest actions that lead to injury or negatively impact an individual's legal, financial, or life
opportunities.

We do not recommend using decision-models in the context of high-risk decision making (e.g. in law enforcement,
legal, finance, or healthcare).

## How to get started

To begin using decision-models, follow the [local playground steps](README.md#local-playgrounds) in the README.
Live model calls need your own Microsoft Foundry deployment and Azure credentials, send your inputs to that
deployment, and may incur charges.

## Evaluation

The code in this repo was evaluated on its ability to run the demos as designed: building and serving them locally,
sending well-formed requests to a Foundry deployment, and applying each demo's questions and code-owned logic
correctly.

### Evaluation methods

We used automated tests (linting, type checks, unit tests) via CICD for all changes to the repo. The UI and Foundry integration is tested manually. The tests run offline and do not call the model.

We did not compare decision-models against baseline methods or benchmarks. The demos use small sample inputs, and
any scores they show are illustrative, not measured accuracy.

The model used was Microsoft-Decision-1.1. For more on this specific model, see its
[documentation](https://learn.microsoft.com/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision).
and the 'Responsible AI' tab of the [MD1.1 model card](https://aka.ms/decision-1.1) its known limitations and risks.

Results may vary if decision-models is used with a different model based on its unique design, configuration, and
training.

### Evaluation results

At a high level, we found that the demos run as designed against a Foundry deployment of Microsoft-Decision-1.1.
How well a decision model works for a particular application must be measured on that application's own data. 

For examples of how to form a benchmark, see a selection of [open-sourced Decision Benchmarks](https://github.com/microsoftconnect/Decision-Benchmarks) we have gathered.  

We have also provided an example of a [hill-climbing skill](https://github.com/microsoft/decision-models/tree/main/.github/skills/hillclimb-md1) to help users improve their own evaluation / benchmark sets.

## Limitations

- Decision-models was developed for demonstration and experimental purposes. Further testing and validation are
  needed before considering its application in commercial or real-world scenarios.
- Decision-models was designed and tested using the English language. Performance in other languages may vary and
  should be assessed by someone who is both an expert in the expected outputs and a native speaker of that
  language.
- Outputs generated by AI may include errors. Users are responsible for assessing the accuracy of model outputs.
  All decisions leveraging outputs of the system should be made with human oversight and not be based solely on
  system outputs.
- Decision-models uses the Microsoft-Decision-1.1 model and inherits any biases, errors, or omissions of that model
  and its training data. See the [MD 1.1 model card](https://aka.ms/decision-1.1)
  to understand its capabilities and limitations.
- There has not been a systematic effort to ensure that systems using decision-models are protected from security
  vulnerabilities such as indirect prompt injection attacks. Any systems using it should take proactive measures to
  harden their systems as appropriate.

## Best practices

Better results can be achieved by:

- asking focused questions with clearly described options;
- validating thresholds on labelled examples from your own use case;
- including an abstain option, such as "cannot tell", where a forced choice is not appropriate;
- keeping actions under the control of ordinary code, with human approval for risky steps; and
- reviewing any changes suggested by an agent skill before using them.

See also [Tips, limitations, and responsible use](README.md#tips-limitations-and-responsible-use) in the README.

We strongly encourage users to use models and services that support robust Responsible AI mitigations, such as
Microsoft Foundry. For more on responsible use:

- [What is Azure AI Content Safety?](https://learn.microsoft.com/azure/ai-services/content-safety/overview)
- [Microsoft Enterprise AI Services Code of Conduct](https://learn.microsoft.com/legal/ai-code-of-conduct)

Users are responsible for sourcing their data legally and ethically. This could include securing appropriate
rights, ensuring consent for use of images, and/or the anonymization of data prior to use.

Users are reminded to be mindful of data privacy concerns and are encouraged to review the privacy policies
associated with any models and data storage solutions interfacing with decision-models.

It is the user's responsibility to ensure that the use of decision-models complies with relevant data protection
regulations and organizational guidelines.

Developers should follow transparency best practices and inform end users when AI contributes to a decision.

## License

[MIT License](LICENSE)

Nothing disclosed here, including the Out-of-scope uses section, should be interpreted as or deemed a restriction or
modification to the license the code is released under.

## Trademarks

This project may contain trademarks or logos for projects, products, or services. Authorized use of Microsoft
trademarks or logos is subject to and must follow
[Microsoft's Trademark & Brand Guidelines](https://www.microsoft.com/legal/intellectualproperty/trademarks/usage/general).
Use of Microsoft trademarks or logos in modified versions of this project must not cause confusion or imply
Microsoft sponsorship. Any use of third-party trademarks or logos are subject to those third-party's policies.

## Contact

This work was conducted by members of Microsoft. We welcome feedback and collaboration from our audience. If you
have suggestions, questions, or observe unexpected or offensive behavior in our technology, please
[contact us](CONTACT_US.md).

If the team receives reports of undesired behavior or identifies issues independently, we will update this
repository with appropriate mitigations.
