import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
// import * as sqs from 'aws-cdk-lib/aws-sqs';

export class PharmaDqStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // S3 bucket for raw shipment files
    const rawShipmentsBucket = new s3.Bucket(this, 'RawShipmentsBucket', {
      bucketName: `pharma-dq-raw-shipments-${this.account}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Lambda function for data quality checks
    const qualityChecker = new lambda.Function(this, 'QualityChecker', {
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lib/handlers/quality-check'),
      timeout: cdk.Duration.minutes(5),
      environment: {
        BUCKET_NAME: rawShipmentsBucket.bucketName,
      },
    });

    // Grant Lambda read and write access to the S3 bucket
    rawShipmentsBucket.grantReadWrite(qualityChecker);

    // Trigger Lambda when a new file is uploaded
    rawShipmentsBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.LambdaDestination(qualityChecker),
    );
  }
}
