<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Process;
use Symfony\Component\Yaml\Yaml;
use Tests\TestCase;

/**
 * The conformance suite runs on pull requests that touch OIDC code
 * (decision 8), which isn't only under app/Oidc: the models, migrations
 * and commands, the login page the bridge signs in on. So
 * bin/ci/conformance-touched lists what can't change the IdP's behaviour,
 * not what can. The workflow itself has no paths filter, so every pull
 * request reports conformance-ok.
 */
class ConformanceWorkflowTest extends TestCase
{
    public function test_every_pull_request_runs_it_but_one_that_only_changes_docs_or_php_tests()
    {
        $workflow = Yaml::parseFile(base_path('../.github/workflows/conformance.yml'));

        $this->assertArrayNotHasKey('paths', $workflow['on']['pull_request'] ?? []);
        $this->assertArrayNotHasKey('paths-ignore', $workflow['on']['pull_request'] ?? []);
        // Without --no-renames git diff lists only a moved file's new path, so
        // OIDC code moved into docs/ would skip the plans.
        $this->assertStringContainsString('$(git diff --name-only --no-renames HEAD^ HEAD | bin/ci/conformance-touched)', implode("\n", array_column($workflow['jobs']['touched']['steps'], 'run')));

        $this->assertSame('false', $this->plans(['docs/install-docker.md', 'docs/nginx.conf', 'README.md', 'web/README.md', 'api/tests/Feature/Oidc/ClaimsTest.php', 'api/tests/Unit/ExampleTest.php']));
        $this->assertSame('false', $this->plans([]));

        foreach (['api/app/Models/User.php', 'api/config/lanyard.php', 'api/database/migrations/0001_01_01_000000_create_users_table.php', 'api/composer.lock', 'api/tests/TestCase.php', 'web/app/pages/login/index.vue', 'conformance/setup.sh', 'tests/e2e/compose/up', 'Dockerfile'] as $path) {
            $this->assertSame('true', $this->plans(['docs/testing.md', $path]), $path);
        }
    }

    public function test_conformance_ok_fails_unless_the_plans_ran_or_the_pull_request_touches_no_oidc_code()
    {
        $jobs = Yaml::parseFile(base_path('../.github/workflows/conformance.yml'))['jobs'];

        // On workflow_dispatch touched is skipped, and the plans run all the
        // same: only a failed touched, or one that found no OIDC code, skips them.
        $this->assertSame("\${{ !cancelled() && needs.touched.result != 'failure' && needs.touched.outputs.plans != 'false' }}", $jobs['plans']['if']);
        // Skipped plans pass only when touched found no OIDC code, not when it
        // was skipped too.
        $this->assertSame("contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') || (needs.plans.result == 'skipped' && needs.touched.outputs.plans != 'false')", $jobs['conformance-ok']['steps'][0]['if']);
    }

    /**
     * @param  list<string>  $paths
     */
    private function plans(array $paths): string
    {
        $result = Process::path(base_path())
            ->input(implode('', array_map(fn ($path) => "$path\n", $paths)))
            ->run(['bash', '../bin/ci/conformance-touched'])
            ->throw();

        return trim($result->output());
    }
}
