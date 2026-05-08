<div align="center">

# 💊 PharmaDQ

### Real-Time Pharmaceutical Data Quality Engine

[![AWS CDK](https://img.shields.io/badge/AWS_CDK-2.241-FF9900?style=for-the-badge&logo=amazon-web-services&logoColor=white)](https://aws.amazon.com/cdk/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18.x-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Jest](https://img.shields.io/badge/Jest-22_Tests_Passing-C21325?style=for-the-badge&logo=jest&logoColor=white)](https://jestjs.io/)
[![Azure Pipelines](https://img.shields.io/badge/Azure_Pipelines-CI%2FCD-0078D7?style=for-the-badge&logo=azure-pipelines&logoColor=white)](https://azure.microsoft.com/en-us/products/devops/pipelines)

<br/>

[![AWS Lambda](https://img.shields.io/badge/Lambda-Serverless-FF9900?style=flat-square&logo=aws-lambda&logoColor=white)](https://aws.amazon.com/lambda/)
[![Amazon S3](https://img.shields.io/badge/S3-Event_Driven-569A31?style=flat-square&logo=amazon-s3&logoColor=white)](https://aws.amazon.com/s3/)
[![CloudFormation](https://img.shields.io/badge/CloudFormation-IaC-E7157B?style=flat-square&logo=amazon-web-services&logoColor=white)](https://aws.amazon.com/cloudformation/)
[![CloudWatch](https://img.shields.io/badge/CloudWatch-Monitoring-FF4F8B?style=flat-square&logo=amazon-cloudwatch&logoColor=white)](https://aws.amazon.com/cloudwatch/)
[![IAM](https://img.shields.io/badge/IAM-Least_Privilege-DD344C?style=flat-square&logo=amazon-web-services&logoColor=white)](https://aws.amazon.com/iam/)
[![esbuild](https://img.shields.io/badge/esbuild-Bundler-FFCF00?style=flat-square&logo=esbuild&logoColor=black)](https://esbuild.github.io/)
[![Git](https://img.shields.io/badge/Git-Version_Control-F05032?style=flat-square&logo=git&logoColor=white)](https://git-scm.com/)

<br/>

An event-driven, serverless data quality pipeline that validates pharmaceutical shipment records in real-time using AWS Lambda, S3 event notifications, and a 12-rule scoring engine deployed entirely through Infrastructure-as-Code with AWS CDK.

[Architecture](#architecture) · [Validation Rules](#-12-rule-validation-engine) · [Quick Start](#-quick-start) · [Testing](#-testing) · [CI/CD](#-cicd-with-azure-devops) · [Blog Post](#-blog-post)

</div>

---

## 🏗️ Architecture

```
                    ┌──────────────────┐
                    │  Supplier drops   │
                    │   CSV into S3     │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   S3 Bucket       │
                    │  (Raw Shipments)  │
                    └────────┬─────────┘
                             │ S3 Event Notification
                             │ (OBJECT_CREATED)
                             ▼
                    ┌──────────────────┐
                    │  Lambda Function  │
                    │ (QualityChecker)  │
                    └────────┬─────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
     ┌────────────┐  ┌────────────┐  ┌────────────┐
     │  Layer 1    │  │  Layer 2    │  │  Layer 3    │
     │  File       │  │  Record     │  │  Scoring &  │
     │ Validation  │→ │ Validation  │→ │  Routing    │
     └─────────────┘  └────────────┘  └──────┬─────┘
                                             │
                                    ┌────────┴────────┐
                                    ▼                 ▼
                           ┌──────────────┐  ┌──────────────┐
                           │  S3: clean/   │  │S3: quarantine/│
                           │  Score = 100  │  │  Score < 100  │
                           └──────────────┘  └──────────────┘
                                    │                 │
                                    └────────┬────────┘
                                             ▼
                                    ┌──────────────┐
                                    │  CloudWatch   │
                                    │    Logs       │
                                    └──────────────┘
```

**Key design decisions:**
- **Event-driven** — Lambda triggers on S3 file arrival, not on a cron schedule. Zero latency between upload and validation.
- **Infrastructure-as-Code** — The entire stack (S3, Lambda, IAM, event wiring) is defined in CDK TypeScript. `cdk deploy` creates everything; `cdk destroy` tears it down.
- **Least-privilege IAM** — CDK auto-generates scoped IAM roles. Lambda gets `s3:GetObject*` and `s3:List*` on one bucket only via `grantRead()`. No wildcard policies.

---

## 📁 Project Structure

```
pharma-dq/
├── bin/
│   └── pharma-dq.ts              # CDK app entry point
├── lib/
│   ├── pharma-dq-stack.ts        # CDK stack (S3 + Lambda + IAM + Events)
│   └── handlers/
│       └── quality-check/
│           ├── index.ts           # Lambda handler (orchestration)
│           ├── validators.ts      # validateFile + validateRecord
│           ├── parser.ts          # CSV parser
│           ├── router.ts          # Routes clean/quarantine to S3
│           └── types.ts           # ShipmentRecord, ValidationResult, constants
├── test/
│   └── pharma-dq.test.ts         # 22 unit tests (Jest)
├── csv_files/                     # Sample shipment CSVs for testing
├── azure-pipelines.yml            # CI/CD pipeline (Test → Deploy)
├── cdk.json                       # CDK configuration
├── tsconfig.json                  # TypeScript config
└── package.json
```

---

## 🔬 12-Rule Validation Engine

Each shipment record is validated against 12 pharma-specific business rules. Every rule produces a pass/fail with a human-readable reason. The quality score is calculated as `(passed / 12) × 100`.

| # | Rule | Validates | Example Failure |
|---|------|-----------|-----------------|
| 1 | Shipment ID | Format: `SHP-XXXXXXXX-XXXX` | `"SHIP-123"` — missing prefix format |
| 2 | Supplier ID | Exists in supplier master list | `"SUP-9999"` — unknown supplier |
| 3 | NDC Code | FDA format: `5-4-2` or `5-3-2` | `"123-45"` — wrong segment count |
| 4 | Drug Name | Present and non-empty | `""` — empty string |
| 5 | Lot Number | Alphanumeric: `LOT####-XX` | `"???"` — doesn't match pattern |
| 6 | Quantity | Positive integer | `-50` — negative value |
| 7 | Unit Price | Positive number | `0` — zero price |
| 8 | Manufacture Date | Valid date, not in the future | `2027-01-01` — future date |
| 9 | Expiry Date | After manufacture date, not expired | `2019-01-01` — already expired |
| 10 | Destination DEA | Valid DEA number format | `"ABC"` — invalid format |
| 11 | Temperature Zone | Valid zone (COLD, CRT, etc.) | `"HOT"` — not a recognized zone |
| 12 | Ship Date | After manufacture date | Ships before it was made |

**Scoring:**
- **100** → Record is clean → written to `s3://bucket/clean/`
- **< 100** → Record is quarantined → written to `s3://bucket/quarantine/` with full failure reasons

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- AWS CLI configured with credentials
- AWS CDK CLI (`npm install -g aws-cdk`)

### Setup

```bash
# Clone the repo
git clone https://github.com/SriGayathri06/pharma-dq.git
cd pharma-dq

# Install dependencies
npm ci

# Compile TypeScript
npm run build

# Run tests
npm test

# Deploy to AWS
cdk synth
cdk deploy
```

### Test with a file upload

```bash
aws s3 cp csv_files/shipments_2024-03-01.csv \
  s3://pharma-dq-raw-shipments-<YOUR_ACCOUNT_ID>/shipments_2024-03-01.csv
```

Then check CloudWatch logs to see the 3-layer validation in action.

---

## 🧪 Testing

22 unit tests covering all validation layers, CSV parsing, and scoring logic.

```bash
npm test
```

```
 PASS  test/pharma-dq.test.ts (5.152 s)
  Layer 1: File Validation
    ✓ valid file name passes
    ✓ file with folder prefix passes
    ✓ non-csv file fails
    ✓ wrong naming convention fails
    ✓ json file fails both checks
  Layer 2: Record Validation
    ✓ perfect record scores 100
    ✓ invalid NDC code fails
    ✓ missing drug name fails
    ✓ invalid supplier fails
    ✓ negative quantity fails
    ✓ expired drug fails
    ✓ future manufacture date fails
    ✓ invalid DEA number fails
    ✓ invalid temperature zone fails
    ✓ invalid shipment ID format fails
    ✓ invalid lot number format fails
    ✓ record with all fields invalid scores 0
  CSV Parser
    ✓ parses valid CSV correctly
    ✓ handles multiple rows
    ✓ handles missing values as empty strings
  Scoring Logic
    ✓ score is calculated as percentage of passed rules
    ✓ score rounds correctly

Test Suites: 1 passed, 1 total
Tests:       22 passed, 22 total
```

**Test strategy:** Start with a known perfect record (score 100), then break exactly one field per test to verify each rule catches its specific violation in isolation.

---

## 🔄 CI/CD with Azure DevOps

The pipeline is defined in [`azure-pipelines.yml`](azure-pipelines.yml) with two stages:

```yaml
stages:
  - stage: Test                    # Gate
    jobs:
      - job: UnitTests
        steps:
          - Install Node.js 18
          - npm ci
          - npx jest --ci          # All 22 tests must pass

  - stage: Deploy                  # Only if tests pass
    dependsOn: Test
    condition: succeeded()
    jobs:
      - job: CDKDeploy
        steps:
          - Install Node.js 18
          - npm ci
          - npm install -g aws-cdk
          - cdk deploy --require-approval never
```

**Pipeline topology:**
- **Trigger:** Push to `main` branch
- **Pool:** `ubuntu-latest`
- **Secrets:** `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` stored in Azure DevOps Library variable group `aws-credentials`
- **Gate:** If any test fails, deployment is blocked. Broken validation logic never reaches production.

---

## 🌿 Git Workflow

This project follows a feature-branch Git workflow mirroring real team practices:

```
main ← feature/task2-quality-handler (PR #1)
     ← fix/lambda-nodejs-bundling   (PR #2)
     ← refactor/modular-handler     (PR #3)
```

Every change goes through: **branch → implement → test locally → push → PR → review → merge → delete branch**.

---

## 🛡️ IAM & Security

CDK auto-generates three IAM roles with scoped permissions:

| Role | Purpose | Permissions |
|------|---------|-------------|
| `QualityCheckerServiceRole` | Lambda execution | `s3:GetBucket*`, `s3:GetObject*`, `s3:List*` on raw bucket only |
| `BucketNotificationHandler` | S3 → Lambda event wiring | Internal CDK helper role |
| `CustomS3AutoDeleteObjects` | Bucket cleanup on `cdk destroy` | Scoped to the raw bucket |

No hand-crafted IAM policies. No wildcard `s3:*` permissions. Least-privilege by default.

---

## 🛣️ Roadmap

- [ ] **Aurora PostgreSQL** — Write validation results to a queryable database instead of S3 JSON
- [ ] **AWS Glue ETL** — Transform clean data and load into Redshift/Snowflake for analytics
- [ ] **SNS/SQS Dead Letter Queue** — Catch Lambda infrastructure failures for retry
- [ ] **Weighted scoring** — Weight expired drug higher than a lot number formatting issue
- [ ] **Multi-environment deployment** — Separate AWS accounts for dev/staging/prod with approval gates
- [ ] **Real-time alerting** — CloudWatch Alarms → SNS → Slack/Email for supplier data quality drops

---

## 🧰 Tech Stack

<table>
<tr>
<td align="center"><strong>Category</strong></td>
<td align="center"><strong>Technology</strong></td>
</tr>
<tr>
<td>Language</td>
<td>TypeScript 5.9</td>
</tr>
<tr>
<td>Runtime</td>
<td>Node.js 18 (AWS Lambda)</td>
</tr>
<tr>
<td>Infrastructure</td>
<td>AWS CDK 2.241 (CloudFormation)</td>
</tr>
<tr>
<td>Compute</td>
<td>AWS Lambda (Serverless)</td>
</tr>
<tr>
<td>Storage</td>
<td>Amazon S3 (Event Notifications)</td>
</tr>
<tr>
<td>Security</td>
<td>AWS IAM (Least Privilege, CDK Grant Methods)</td>
</tr>
<tr>
<td>Monitoring</td>
<td>Amazon CloudWatch Logs</td>
</tr>
<tr>
<td>Bundler</td>
<td>esbuild (via NodejsFunction)</td>
</tr>
<tr>
<td>Testing</td>
<td>Jest + ts-jest (22 tests)</td>
</tr>
<tr>
<td>CI/CD</td>
<td>Azure DevOps Pipelines</td>
</tr>
<tr>
<td>Version Control</td>
<td>Git + GitHub (Feature Branch Workflow)</td>
</tr>
<tr>
<td>AWS SDK</td>
<td>@aws-sdk/client-s3 v3</td>
</tr>
</table>

---

## 📝 Blog Post

Read the full project deep-dive on Medium: *[Will Drag-and-Drop Data Pipelines Survive Production?](https://medium.com/@saisahithi2001/will-drag-and-drop-data-pipelines-survive-production-i-built-the-answer-from-scratch-b97ee09bed2a)*

---

## 📄 License

This project is for educational and portfolio purposes.

---

<div align="center">

**Built by [Sri Gayathri Sahithi Morapakala](https://github.com/SriGayathri06)**

*If this project helped you think differently about data engineering, give it a ⭐*

</div>
