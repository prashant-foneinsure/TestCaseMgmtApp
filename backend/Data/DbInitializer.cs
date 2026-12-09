using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Data;

/// <summary>
/// Idempotent startup seeder creating the initial admin user, sample projects, and 4-level CORE module tree.
/// </summary>
public static class DbInitializer
{
    public static async Task SeedAsync(IServiceProvider services, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        await db.Database.MigrateAsync(ct);

        await EnsureLegacyUsersHaveUsernamesAsync(db, ct);

        // Idempotent guard: seed initial users, projects, and module tree only on an empty Users table.
        if (!await db.Users.IgnoreQueryFilters().AnyAsync(ct))
        {
            await SeedUsersProjectsAndModulesAsync(db, passwordHasher, ct);
        }

        // Idempotent guard: seed sample test cases only on an empty TestCases table.
        if (!await db.TestCases.IgnoreQueryFilters().AnyAsync(ct))
        {
            await SeedSampleTestCasesAsync(db, ct);
        }

        // Idempotent guard: seed sample work items only on an empty WorkItems table.
        if (!await db.WorkItems.IgnoreQueryFilters().AnyAsync(ct))
        {
            await SeedSampleWorkItemsAsync(db, ct);
        }

        // Idempotent guard: seed requirement-to-test-case links only on an empty WorkItemTestCases table.
        if (!await db.WorkItemTestCases.IgnoreQueryFilters().AnyAsync(ct))
        {
            await SeedSampleWorkItemTestCasesAsync(db, ct);
        }
    }

    private static async Task EnsureLegacyUsersHaveUsernamesAsync(AppDbContext db, CancellationToken ct)
    {
        var users = await db.Users
            .IgnoreQueryFilters()
            .OrderBy(u => u.Id)
            .ToListAsync(ct);

        if (users.Count == 0)
        {
            return;
        }

        var changed = false;
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var user in users.Where(u => !string.IsNullOrWhiteSpace(u.Username)))
        {
            user.Username = user.Username.Trim();
            used.Add(user.Username);

            if (string.IsNullOrWhiteSpace(user.Email))
            {
                if (user.Email is not null)
                {
                    user.Email = null;
                    changed = true;
                }
            }
            else
            {
                var trimmedEmail = user.Email.Trim();
                if (!string.Equals(user.Email, trimmedEmail, StringComparison.Ordinal))
                {
                    user.Email = trimmedEmail;
                    changed = true;
                }
            }
        }

        foreach (var user in users.Where(u => string.IsNullOrWhiteSpace(u.Username)))
        {
            var baseName = DeriveUsernameBase(user);
            user.Username = EnsureUniqueUsername(baseName, used, user.Id);
            used.Add(user.Username);
            changed = true;

            if (string.IsNullOrWhiteSpace(user.Email))
            {
                user.Email = null;
            }
        }

        if (changed)
        {
            await db.SaveChangesAsync(ct);
        }
    }

    private static string DeriveUsernameBase(User user)
    {
        var email = user.Email?.Trim();
        if (!string.IsNullOrWhiteSpace(email))
        {
            var at = email.IndexOf('@');
            var local = at > 0 ? email[..at] : email;
            if (!string.IsNullOrWhiteSpace(local))
            {
                return local.Trim();
            }
        }

        var fromName = new string((user.FullName ?? string.Empty)
            .Trim()
            .ToLowerInvariant()
            .Select(ch => char.IsLetterOrDigit(ch) ? ch : '.')
            .ToArray()).Trim('.');

        if (!string.IsNullOrWhiteSpace(fromName))
        {
            return fromName;
        }

        return user.Id > 0 ? $"user{user.Id}" : "user";
    }

    private static string EnsureUniqueUsername(string baseName, HashSet<string> used, int userId)
    {
        var normalizedBase = string.IsNullOrWhiteSpace(baseName) ? $"user{userId}" : baseName.Trim();
        if (normalizedBase.Length > 100)
        {
            normalizedBase = normalizedBase[..100];
        }

        var candidate = normalizedBase;
        var suffix = 1;
        while (!used.Add(candidate))
        {
            var tail = $"_{suffix++}";
            var maxBaseLength = Math.Max(1, 100 - tail.Length);
            var head = normalizedBase.Length > maxBaseLength ? normalizedBase[..maxBaseLength] : normalizedBase;
            candidate = head + tail;
        }

        return candidate;
    }

    private static async Task SeedUsersProjectsAndModulesAsync(
        AppDbContext db,
        IPasswordHasher<User> passwordHasher,
        CancellationToken ct)
    {

        var now = DateTime.UtcNow;

        var admin = new User
        {
            FullName = "System Administrator",
            Username = "admin",
            Email = null,
            SystemRole = SystemRole.Admin,
            MustChangePassword = true,
            IsActive = true,
            CreatedAt = now
        };
        admin.PasswordHash = passwordHasher.HashPassword(admin, "Admin@123");

        var coreProject = new Project
        {
            Code = "CORE",
            Name = "Core Platform",
            Description = "Core insurance & platform test suite",
            NextCaseNumber = 1,
            NextWorkItemNumber = 1,
            IsArchived = false,
            CreatedAt = now
        };

        var portalProject = new Project
        {
            Code = "PORTAL",
            Name = "Customer Portal",
            Description = "Self-service customer portal test suite",
            NextCaseNumber = 1,
            NextWorkItemNumber = 1,
            IsArchived = false,
            CreatedAt = now
        };

        db.Users.Add(admin);
        db.Projects.AddRange(coreProject, portalProject);
        await db.SaveChangesAsync(ct);

        db.ProjectMembers.AddRange(
            new ProjectMember { ProjectId = coreProject.Id, UserId = admin.Id, Role = ProjectRole.Admin },
            new ProjectMember { ProjectId = portalProject.Id, UserId = admin.Id, Role = ProjectRole.Admin }
        );

        // 4-level deep CORE module tree + siblings for tree assembly, move, and soft-delete verification.
        var policyMgmt = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Policy Management",
            Description = "End-to-end policy lifecycle test cases",
            SortOrder = 1,
            CreatedAt = now
        };
        var claims = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Claims Processing",
            Description = "Claims intake and adjudication",
            SortOrder = 2,
            CreatedAt = now
        };
        var billing = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Billing & Payments",
            Description = "Invoicing, collections, and payment gateways",
            SortOrder = 3,
            CreatedAt = now
        };

        db.Modules.AddRange(policyMgmt, claims, billing);
        await db.SaveChangesAsync(ct);

        var underwriting = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = policyMgmt.Id,
            Name = "Underwriting",
            Description = "Risk evaluation and underwriting rules",
            SortOrder = 1,
            CreatedAt = now
        };
        var policyIssuance = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = policyMgmt.Id,
            Name = "Policy Issuance",
            Description = "Schedule generation and policy binding",
            SortOrder = 2,
            CreatedAt = now
        };
        var fnolIntake = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = claims.Id,
            Name = "FNOL Intake",
            Description = "First notice of loss submission flows",
            SortOrder = 1,
            CreatedAt = now
        };

        db.Modules.AddRange(underwriting, policyIssuance, fnolIntake);
        await db.SaveChangesAsync(ct);

        var medical = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = underwriting.Id,
            Name = "Medical",
            Description = "Medical underwriting assessments",
            SortOrder = 1,
            CreatedAt = now
        };
        var financial = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = underwriting.Id,
            Name = "Financial",
            Description = "Income and financial eligibility checks",
            SortOrder = 2,
            CreatedAt = now
        };

        db.Modules.AddRange(medical, financial);
        await db.SaveChangesAsync(ct);

        var docVerification = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = medical.Id,
            Name = "Document Verification",
            Description = "Lab report and medical certificate verification",
            SortOrder = 1,
            CreatedAt = now
        };

        db.Modules.Add(docVerification);
        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedSampleTestCasesAsync(AppDbContext db, CancellationToken ct)
    {
        var coreProject = await db.Projects
            .AsNoTracking()
            .Where(p => p.Code == "CORE")
            .Select(p => new { p.Id, p.Code })
            .FirstOrDefaultAsync(ct);

        var creator = await db.Users
            .AsNoTracking()
            .OrderBy(u => u.Id)
            .Select(u => new { u.Id })
            .FirstOrDefaultAsync(ct);

        if (coreProject is null || creator is null)
        {
            return;
        }

        var moduleLookup = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == coreProject.Id)
            .ToDictionaryAsync(m => m.Name, m => m.Id, StringComparer.OrdinalIgnoreCase, ct);

        if (!moduleLookup.TryGetValue("Policy Management", out var policyMgmtId) ||
            !moduleLookup.TryGetValue("Underwriting", out var underwritingId) ||
            !moduleLookup.TryGetValue("Policy Issuance", out var issuanceId) ||
            !moduleLookup.TryGetValue("Medical", out var medicalId) ||
            !moduleLookup.TryGetValue("Financial", out var financialId) ||
            !moduleLookup.TryGetValue("Document Verification", out var docVerificationId) ||
            !moduleLookup.TryGetValue("FNOL Intake", out var fnolId))
        {
            return;
        }

        var samples = new[]
        {
            new SampleCaseSeed(
                policyMgmtId,
                "Verify draft policy quote calculation with multi-rider endorsement",
                "Authenticated underwriter session with active product rate table.",
                TestCasePriority.High,
                TestCaseType.Functional,
                AutomationStatus.Automated,
                ["policy", "quote", "smoke"],
                [
                    ("Create a new term life quote with base sum assured 1,000,000", "Age: 34, Term: 20 years", "Base premium is calculated without rounding errors."),
                    ("Attach accidental death and critical illness riders", "Rider coverage: 250,000 each", "Rider premiums and total annual premium recalculate accurately."),
                    ("Save quote as Draft", null, "Quote status is Draft and quote reference ID is generated.")
                ]),
            new SampleCaseSeed(
                underwritingId,
                "Auto-approve standard risk application within STP threshold",
                "Applicant meets age 18-45 and sum assured <= 500,000 with clean disclosures.",
                TestCasePriority.Critical,
                TestCaseType.Smoke,
                AutomationStatus.Automated,
                ["underwriting", "stp", "smoke"],
                [
                    ("Submit new application with clean health and lifestyle declarations", "Sum Assured: 400,000; BMI: 23.1", "Rule engine evaluates application without referral flags."),
                    ("Verify straight-through processing decision", null, "Application transitions directly to Approved for Issuance.")
                ]),
            new SampleCaseSeed(
                underwritingId,
                "Refer application to senior underwriter when cumulative exposure exceeds limit",
                "Applicant holds an existing active policy in CORE.",
                TestCasePriority.High,
                TestCaseType.Regression,
                AutomationStatus.Manual,
                ["underwriting", "referral", "exposure"],
                [
                    ("Retrieve applicant with existing 800,000 active policy", "Customer ID: CUST-1042", "Existing coverage is loaded in exposure summary."),
                    ("Submit second application for 500,000", "Combined exposure: 1,300,000", "System flags cumulative limit breach and routes case to Senior Underwriter queue.")
                ]),
            new SampleCaseSeed(
                medicalId,
                "Require tele-medical questionnaire when BMI exceeds configured threshold",
                "Medical underwriting rule matrix v2.4 is active.",
                TestCasePriority.Medium,
                TestCaseType.Functional,
                AutomationStatus.ToBeAutomated,
                ["medical", "bmi", "rules"],
                [
                    ("Enter applicant height and weight resulting in BMI 33.5", "Height: 170 cm, Weight: 97 kg", "BMI badge displays 33.5 in amber warning state."),
                    ("Run medical requirements check", null, "Tele-medical questionnaire requirement is automatically added to pending checklist.")
                ]),
            new SampleCaseSeed(
                financialId,
                "Validate annual income-to-coverage ratio rejection rule",
                "Financial underwriting limits configured at 15x annual income.",
                TestCasePriority.Medium,
                TestCaseType.Functional,
                AutomationStatus.Manual,
                ["financial", "eligibility"],
                [
                    ("Input declared annual income and requested coverage exceeding 15x", "Income: 40,000; Coverage: 900,000", "Validation warning highlights excessive coverage multiple."),
                    ("Attempt to submit for financial sign-off", null, "Submission is blocked until coverage is reduced or exception justification is attached.")
                ]),
            new SampleCaseSeed(
                docVerificationId,
                "Reject corrupted or password-protected lab report PDF upload",
                "Pending medical document requirement exists on application.",
                TestCasePriority.High,
                TestCaseType.Security,
                AutomationStatus.ToBeAutomated,
                ["documents", "security", "validation"],
                [
                    ("Select a password-protected PDF on the Lab Report requirement row", "File: encrypted_cbc_report.pdf", "Client previews upload attempt."),
                    ("Click Upload & Verify", null, "API rejects the file with clear validation error and requirement remains Pending.")
                ]),
            new SampleCaseSeed(
                issuanceId,
                "Generate policy schedule PDF and dispatch welcome pack on binding",
                "Underwriting approved and initial modal premium payment settled.",
                TestCasePriority.Critical,
                TestCaseType.Smoke,
                AutomationStatus.Automated,
                ["issuance", "pdf", "smoke"],
                [
                    ("Trigger Issue Policy action on paid application", "Payment Ref: PAY-88912", "Policy number is allocated and status changes to In Force."),
                    ("Download generated policy schedule PDF", null, "PDF contains accurate policyholder details, riders, and effective dates.")
                ]),
            new SampleCaseSeed(
                fnolId,
                "Register First Notice of Loss claim against active in-force policy",
                "Policy is In Force and event date falls within policy coverage period.",
                TestCasePriority.High,
                TestCaseType.Functional,
                AutomationStatus.Manual,
                ["claims", "fnol"],
                [
                    ("Search active policy by policy number and open FNOL wizard", "Status: In Force", "Policy coverage summary populates in FNOL header."),
                    ("Enter loss date, incident description, and claimant contact", "Loss Date: within active term", "FNOL claim ticket is created in Submitted state with claim number.")
                ])
        };

        var caseNumberService = new CaseNumberService(db);
        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        foreach (var sample in samples)
        {
            var (caseNumber, caseKey) = await caseNumberService.AllocateNextCaseKeyAsync(
                coreProject.Id,
                coreProject.Code,
                ct);

            var (storedTags, _) = TestCaseHelper.NormalizeTags(sample.Tags);

            var testCase = new TestCase
            {
                ProjectId = coreProject.Id,
                ModuleId = sample.ModuleId,
                CaseNumber = caseNumber,
                CaseKey = caseKey,
                Title = sample.Title,
                Preconditions = sample.Preconditions,
                Priority = sample.Priority,
                Type = sample.Type,
                AutomationStatus = sample.AutomationStatus,
                Tags = storedTags,
                Version = 1,
                CreatedByUserId = creator.Id,
                UpdatedByUserId = creator.Id,
                CreatedAt = now,
                UpdatedAt = now
            };

            for (var i = 0; i < sample.Steps.Length; i++)
            {
                var (action, testData, expected) = sample.Steps[i];
                testCase.Steps.Add(new TestStep
                {
                    StepNumber = i + 1,
                    Action = action,
                    TestData = testData,
                    ExpectedResult = expected
                });
            }

            db.TestCases.Add(testCase);
            await db.SaveChangesAsync(ct);

            var orderedSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();
            db.TestCaseHistory.Add(new TestCaseHistory
            {
                TestCaseId = testCase.Id,
                Version = 1,
                ChangedByUserId = creator.Id,
                ChangedAt = now,
                Summary = $"Seeded initial test case with {orderedSteps.Count} steps",
                SnapshotJson = TestCaseHelper.BuildSnapshotJson(testCase, orderedSteps)
            });

            await db.SaveChangesAsync(ct);
        }

        await transaction.CommitAsync(ct);
    }

    private static async Task SeedSampleWorkItemsAsync(AppDbContext db, CancellationToken ct)
    {
        var targetProject = await db.Projects
            .AsNoTracking()
            .Where(p => p.Code == "CORE")
            .Select(p => new { p.Id, p.Code })
            .FirstOrDefaultAsync(ct)
            ?? await db.Projects
                .AsNoTracking()
                .OrderBy(p => p.Id)
                .Select(p => new { p.Id, p.Code })
                .FirstOrDefaultAsync(ct);

        var users = await db.Users
            .AsNoTracking()
            .Where(u => u.IsActive)
            .OrderBy(u => u.Id)
            .Select(u => new { u.Id, u.FullName })
            .Take(2)
            .ToListAsync(ct);

        if (targetProject is null || users.Count == 0)
        {
            return;
        }

        var primaryUser = users[0];
        var secondaryUser = users.Count > 1 ? users[1] : users[0];
        var numberService = new WorkItemNumberService(db);
        var baseTime = DateTime.UtcNow.AddDays(-3);

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        async Task<WorkItem> AddItemAsync(
            WorkItemType type,
            int? parentId,
            string title,
            string? description,
            string? acceptanceCriteria,
            WorkItemStatus status,
            WorkItemPriority priority,
            int? assigneeUserId,
            DateTime timestamp)
        {
            var (number, key) = await numberService.AllocateNextWorkItemKeyAsync(
                targetProject.Id,
                targetProject.Code,
                ct);

            var item = new WorkItem
            {
                ProjectId = targetProject.Id,
                WorkItemNumber = number,
                WorkItemKey = key,
                Type = type,
                ParentId = parentId,
                Title = title,
                Description = description,
                AcceptanceCriteria = acceptanceCriteria,
                Status = status,
                Priority = priority,
                AssigneeUserId = assigneeUserId,
                CreatedByUserId = primaryUser.Id,
                UpdatedByUserId = primaryUser.Id,
                CreatedAt = timestamp,
                UpdatedAt = timestamp
            };

            db.WorkItems.Add(item);
            await db.SaveChangesAsync(ct);

            db.WorkItemHistory.Add(new WorkItemHistory
            {
                WorkItemId = item.Id,
                ChangedByUserId = primaryUser.Id,
                ChangedAt = timestamp,
                FieldName = "Created",
                OldValue = null,
                NewValue = item.WorkItemKey,
                Summary = $"Created {item.Type} {item.WorkItemKey} (Backlog)"
            });

            return item;
        }

        var epic = await AddItemAsync(
            WorkItemType.Epic,
            null,
            "Underwriting & Policy Issuance Automation",
            "End-to-end automation for straight-through underwriting evaluation, document checks, and schedule generation.",
            "All clean STP applications issue within 5 seconds and referral cases route cleanly to senior underwriters.",
            WorkItemStatus.InProgress,
            WorkItemPriority.High,
            primaryUser.Id,
            baseTime);

        var requirement = await AddItemAsync(
            WorkItemType.Requirement,
            epic.Id,
            "Straight-Through Processing (STP) Eligibility Rules",
            "Evaluate applicant age, sum assured, BMI thresholds, and cumulative exposure against underwriting rule matrix v2.4.",
            "- Age 18-45 and sum assured <= 500,000 auto-approves\n- Cumulative exposure > 1,000,000 refers to Senior Underwriter\n- BMI > 32 triggers tele-medical questionnaire",
            WorkItemStatus.InReview,
            WorkItemPriority.High,
            secondaryUser.Id,
            baseTime.AddHours(2));

        var story = await AddItemAsync(
            WorkItemType.Story,
            epic.Id,
            "Policy Schedule PDF Generation & Download",
            "Generate a signed PDF policy schedule upon modal premium settlement and allow instant download.",
            "- PDF renders policyholder, sum assured, riders, and effective dates\n- Download works when optional riders list is empty",
            WorkItemStatus.InProgress,
            WorkItemPriority.Medium,
            primaryUser.Id,
            baseTime.AddHours(3));

        var taskDone = await AddItemAsync(
            WorkItemType.Task,
            requirement.Id,
            "Implement BMI and cumulative exposure threshold calculator",
            "Add deterministic rule evaluation service for combined policy exposure and BMI warning flags.",
            null,
            WorkItemStatus.Done,
            WorkItemPriority.Medium,
            secondaryUser.Id,
            baseTime.AddHours(6));

        var taskTodo = await AddItemAsync(
            WorkItemType.Task,
            story.Id,
            "Configure PDF schedule template header and rider table bindings",
            "Bind policyholder summary block and conditional rider endorsement rows in the schedule template.",
            null,
            WorkItemStatus.ToDo,
            WorkItemPriority.Low,
            null,
            baseTime.AddHours(8));

        var bugCritical = await AddItemAsync(
            WorkItemType.Bug,
            requirement.Id,
            "Password-protected lab PDF upload returns HTTP 500 instead of 400 validation error",
            "Uploading an encrypted PDF during document verification throws an unhandled PdfSharp exception instead of returning ProblemDetails 400.",
            "Encrypted or corrupted PDFs return 400 Bad Request with clear validation details.",
            WorkItemStatus.ToDo,
            WorkItemPriority.Critical,
            secondaryUser.Id,
            baseTime.AddHours(12));

        var bugBacklog = await AddItemAsync(
            WorkItemType.Bug,
            story.Id,
            "Policy schedule download fails when zero rider endorsements are attached",
            "Null reference occurs in the rider summary loop when a base-only policy is bound without riders.",
            null,
            WorkItemStatus.Backlog,
            WorkItemPriority.High,
            null,
            baseTime.AddHours(14));

        db.WorkItemHistory.AddRange(
            new WorkItemHistory
            {
                WorkItemId = epic.Id,
                ChangedByUserId = primaryUser.Id,
                ChangedAt = baseTime.AddHours(1),
                FieldName = "Status",
                OldValue = nameof(WorkItemStatus.Backlog),
                NewValue = nameof(WorkItemStatus.InProgress),
                Summary = "Changed status from Backlog to InProgress"
            },
            new WorkItemHistory
            {
                WorkItemId = taskDone.Id,
                ChangedByUserId = secondaryUser.Id,
                ChangedAt = baseTime.AddHours(10),
                FieldName = "Status",
                OldValue = nameof(WorkItemStatus.InProgress),
                NewValue = nameof(WorkItemStatus.Done),
                Summary = "Changed status from InProgress to Done"
            },
            new WorkItemHistory
            {
                WorkItemId = bugCritical.Id,
                ChangedByUserId = primaryUser.Id,
                ChangedAt = baseTime.AddHours(13),
                FieldName = "Priority",
                OldValue = nameof(WorkItemPriority.High),
                NewValue = nameof(WorkItemPriority.Critical),
                Summary = "Changed priority from High to Critical"
            });

        db.WorkItemComments.AddRange(
            new WorkItemComment
            {
                WorkItemId = requirement.Id,
                AuthorUserId = primaryUser.Id,
                Body = "Confirmed with underwriting leads that cumulative exposure checks apply across active and pending policies.",
                CreatedAt = baseTime.AddHours(4),
                UpdatedAt = baseTime.AddHours(4)
            },
            new WorkItemComment
            {
                WorkItemId = bugCritical.Id,
                AuthorUserId = secondaryUser.Id,
                Body = "Reproduced locally using an AES-encrypted lab report PDF; catching InvalidPasswordException fixes the 500.",
                CreatedAt = baseTime.AddHours(15),
                UpdatedAt = baseTime.AddHours(15)
            },
            new WorkItemComment
            {
                WorkItemId = bugCritical.Id,
                AuthorUserId = primaryUser.Id,
                Body = "Bumped priority to Critical so QA can re-verify against the Document Verification suite.",
                CreatedAt = baseTime.AddHours(16),
                UpdatedAt = baseTime.AddHours(16)
            });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    private static async Task SeedSampleWorkItemTestCasesAsync(AppDbContext db, CancellationToken ct)
    {
        const string stpRequirementTitle = "Straight-Through Processing (STP) Eligibility Rules";

        var coreProjectId = await db.Projects
            .AsNoTracking()
            .Where(p => p.Code == "CORE")
            .Select(p => (int?)p.Id)
            .FirstOrDefaultAsync(ct);

        var stpRequirement = await db.WorkItems
            .AsNoTracking()
            .Where(w =>
                (coreProjectId == null || w.ProjectId == coreProjectId.Value) &&
                w.Type == WorkItemType.Requirement &&
                w.Title == stpRequirementTitle)
            .OrderBy(w => w.Id)
            .Select(w => new { w.Id, w.ProjectId })
            .FirstOrDefaultAsync(ct);

        var creatorId = await db.Users
            .AsNoTracking()
            .Where(u => u.IsActive)
            .OrderBy(u => u.Id)
            .Select(u => (int?)u.Id)
            .FirstOrDefaultAsync(ct);

        if (stpRequirement is null || creatorId is null)
        {
            return;
        }

        var hasOtherRequirementOrStory = await db.WorkItems
            .AsNoTracking()
            .AnyAsync(w =>
                w.ProjectId == stpRequirement.ProjectId &&
                (w.Type == WorkItemType.Requirement || w.Type == WorkItemType.Story) &&
                w.Id != stpRequirement.Id, ct);

        if (!hasOtherRequirementOrStory)
        {
            return;
        }

        var targetCaseTitles = new[]
        {
            "Auto-approve standard risk application within STP threshold",
            "Refer application to senior underwriter when cumulative exposure exceeds limit",
            "Require tele-medical questionnaire when BMI exceeds configured threshold"
        };

        var stpCases = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == stpRequirement.ProjectId && targetCaseTitles.Contains(tc.Title))
            .OrderBy(tc => tc.CaseNumber)
            .Select(tc => new { tc.Id, tc.CaseKey })
            .ToListAsync(ct);

        if (stpCases.Count == 0)
        {
            return;
        }

        var now = DateTime.UtcNow;
        foreach (var tc in stpCases)
        {
            db.WorkItemTestCases.Add(new WorkItemTestCase
            {
                WorkItemId = stpRequirement.Id,
                TestCaseId = tc.Id,
                CreatedByUserId = creatorId.Value,
                CreatedAt = now
            });
        }

        var linkedKeys = stpCases.Select(tc => tc.CaseKey).ToList();
        db.WorkItemHistory.Add(new WorkItemHistory
        {
            WorkItemId = stpRequirement.Id,
            ChangedByUserId = creatorId.Value,
            ChangedAt = now,
            FieldName = "TestCases",
            OldValue = null,
            NewValue = string.Join(", ", linkedKeys),
            Summary = $"Linked {linkedKeys.Count} test cases ({string.Join(", ", linkedKeys)})"
        });

        await db.SaveChangesAsync(ct);
    }

    private sealed record SampleCaseSeed(
        int ModuleId,
        string Title,
        string Preconditions,
        TestCasePriority Priority,
        TestCaseType Type,
        AutomationStatus AutomationStatus,
        string[] Tags,
        (string Action, string? TestData, string ExpectedResult)[] Steps);
}
