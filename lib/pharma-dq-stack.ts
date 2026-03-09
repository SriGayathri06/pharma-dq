import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export class PharmaDqStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // S3 bucket for raw shipment files
    const rawShipmentsBucket = new s3.Bucket(this, 'RawShipmentsBucket', {
      bucketName: `pharma-dq-raw-shipments-${this.account}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Lambda function using NodejsFunction — auto-compiles TypeScript
    const qualityChecker = new NodejsFunction(this, 'QualityChecker', {
      runtime: Runtime.NODEJS_18_X,
      entry: 'lib/handlers/quality-check/index.ts',
      handler: 'handler',
      timeout: cdk.Duration.minutes(5),
      environment: {
        BUCKET_NAME: rawShipmentsBucket.bucketName,
      },
    });

    // Grant Lambda read/write access to the S3 bucket
    rawShipmentsBucket.grantReadWrite(qualityChecker);

    // Trigger Lambda when a new file is uploaded
    rawShipmentsBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.LambdaDestination(qualityChecker),
    );
  }
}