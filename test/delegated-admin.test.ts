import * as cdk from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { P6LzSraInspector } from '../src/constructs/p6-lz-sra-inspector'
import { ManagementAccountInspectorStack2 } from '../src/stacks/management-2-inspector'
import { ManagementAccountSecurityHubStack2 } from '../src/stacks/management-2-securityhub'

const managementAccountId = '111111111111'
const auditAccountId = '222222222222'
const region = 'us-east-1'

function sdkCall(template: Template, logicalIdPrefix: string, phase: 'Create' | 'Delete' | 'Update'): any {
  const resources = template.findResources('Custom::AWS')
  const id = Object.keys(resources).find(key => key.startsWith(logicalIdPrefix))
  const call = id ? resources[id]?.Properties?.[phase] : undefined
  if (!call) {
    throw new Error(`no ${phase} call on a Custom::AWS resource starting with ${logicalIdPrefix}`)
  }
  return JSON.parse(call)
}

it('management security hub stack designates the audit account through Security Hub', () => {
  const app = new cdk.App()
  const stack = new ManagementAccountSecurityHubStack2(app, 'SecurityHub', {
    env: { account: managementAccountId, region },
    auditAccountId,
  })
  const template = Template.fromStack(stack)

  template.resourceCountIs('AWS::SecurityHub::DelegatedAdmin', 1)
  template.hasResource('AWS::SecurityHub::DelegatedAdmin', {
    Properties: { AdminAccountId: auditAccountId },
    DependsOn: Match.arrayWith([
      Match.stringLikeRegexp('^SecurityHubDelegatedAdminRegisterDelegatedAdmin'),
    ]),
  })
})

it('management inspector stack enables the inspector2 delegated admin', () => {
  const app = new cdk.App()
  const stack = new ManagementAccountInspectorStack2(app, 'Inspector', {
    env: { account: managementAccountId, region },
    auditAccountId,
  })
  const template = Template.fromStack(stack)

  const create = sdkCall(template, 'EnableInspector2DelegatedAdmin', 'Create')
  expect(create.service).toBe('Inspector2')
  expect(create.action).toBe('enableDelegatedAdminAccount')
  expect(create.parameters).toEqual({ delegatedAdminAccountId: auditAccountId })
  expect(create.ignoreErrorCodesMatching).toBe('ConflictException')

  template.hasResource('Custom::AWS', {
    Properties: {
      Create: Match.stringLikeRegexp('enableDelegatedAdminAccount'),
    },
    DependsOn: Match.arrayWith([
      Match.stringLikeRegexp('^InspectorDelegatedAdminRegisterDelegatedAdmin'),
    ]),
  })
  template.hasResourceProperties('AWS::IAM::Policy', {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: Match.arrayWith(['inspector2:EnableDelegatedAdminAccount', 'organizations:RegisterDelegatedAdministrator']),
        }),
      ]),
    },
  })
})

it('audit inspector construct no longer enables the delegated admin and sends a valid autoEnable', () => {
  const app = new cdk.App()
  const stack = new cdk.Stack(app, 'Audit', {
    env: { account: auditAccountId, region },
  })
  new P6LzSraInspector(stack, 'P6LzSraInspector', {
    auditAccountId,
    principals: [managementAccountId, auditAccountId],
  })
  const template = Template.fromStack(stack)

  const calls = Object.values(template.findResources('Custom::AWS')).map((r: any) => r.Properties.Create)
  expect(calls.some((c: string) => c.includes('enableDelegatedAdminAccount'))).toBe(false)

  const create = sdkCall(template, 'P6LzSraInspectorUpdateInspector2OrgConfig', 'Create')
  expect(create.parameters.autoEnable).toEqual({ ec2: true, ecr: true, lambda: true })
})
