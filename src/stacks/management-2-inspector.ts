import type { Construct } from 'constructs'
import type { IP6LzAccountIds } from '../types'
import * as cdk from 'aws-cdk-lib'
import * as iam from 'aws-cdk-lib/aws-iam'
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from 'aws-cdk-lib/custom-resources'
import { InspectorDelegatedAdmin } from '../constructs/p6-lz-delegators'

interface ManagementAccountInspectorStack2Props extends cdk.StackProps, IP6LzAccountIds {}

export class ManagementAccountInspectorStack2 extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ManagementAccountInspectorStack2Props) {
    super(scope, id, props)

    const orgDelegation = new InspectorDelegatedAdmin(this, 'InspectorDelegatedAdmin', props.auditAccountId!)

    // Only the organization management account may call
    // inspector2:EnableDelegatedAdminAccount. Calling it from the audit account
    // fails with "Invoking account does not have access to enable delegated
    // administrator account". ConflictException means it is already enabled.
    const admin = new AwsCustomResource(this, 'EnableInspector2DelegatedAdmin', {
      onCreate: {
        service: 'Inspector2',
        action: 'enableDelegatedAdminAccount',
        parameters: {
          delegatedAdminAccountId: props.auditAccountId,
        },
        physicalResourceId: PhysicalResourceId.of(`EnableInspector2DelegatedAdmin-${props.auditAccountId}`),
        ignoreErrorCodesMatching: 'ConflictException',
      },
      policy: AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          actions: [
            'inspector2:EnableDelegatedAdminAccount',
            'organizations:DescribeAccount',
            'organizations:DescribeOrganization',
            'organizations:DescribeOrganizationalUnit',
            'organizations:EnableAWSServiceAccess',
            'organizations:ListAWSServiceAccessForOrganization',
            'organizations:ListDelegatedAdministrators',
            'organizations:RegisterDelegatedAdministrator',
          ],
          resources: ['*'],
        }),
        new iam.PolicyStatement({
          actions: ['iam:CreateServiceLinkedRole'],
          resources: ['*'],
          conditions: {
            StringLike: { 'iam:AWSServiceName': 'inspector2.amazonaws.com' },
          },
        }),
      ]),
    })
    admin.node.addDependency(orgDelegation)
  }
}
