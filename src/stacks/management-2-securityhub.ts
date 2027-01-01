import type { Construct } from 'constructs'
import type { IP6LzAccountIds } from '../types'
import * as cdk from 'aws-cdk-lib'
import * as securityhub from 'aws-cdk-lib/aws-securityhub'
import { SecurityHubDelegatedAdmin } from '../constructs/p6-lz-delegators'

interface ManagementAccountSecurityHubStack2Props extends cdk.StackProps, IP6LzAccountIds {}

export class ManagementAccountSecurityHubStack2 extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ManagementAccountSecurityHubStack2Props) {
    super(scope, id, props)

    const orgDelegation = new SecurityHubDelegatedAdmin(this, 'SecurityHubDelegatedAdmin', props.auditAccountId!)

    // Security Hub ignores a delegated admin registered only through the
    // Organizations API. The management account must call
    // securityhub:EnableOrganizationAdminAccount (this resource) before the
    // audit account can set the organization configuration in p6-lz-audit-2.
    const admin = new securityhub.CfnDelegatedAdmin(this, 'SecurityHubOrganizationAdmin', {
      adminAccountId: props.auditAccountId!,
    })
    admin.node.addDependency(orgDelegation)
  }
}
