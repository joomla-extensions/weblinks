describe('Test that weblinks API endpoint', () => {
  afterEach(() => cy.task('queryDB', "DELETE FROM #__weblinks WHERE title LIKE '%automated test weblink%'"));

  it('can deliver a list of weblinks', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink' })
      .then(() => cy.api_get('/weblinks'))
      .then((response) => cy.wrap(response).its('body').its('data.0').its('attributes')
        .its('title')
        .should('include', 'automated test weblink'));
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can deliver a single weblink', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink' })
      .then((weblink) => cy.api_get(`/weblinks/${weblink.id}`))
      .then((response) => cy.wrap(response).its('body').its('data').its('attributes')
        .its('title')
        .should('include', 'automated test weblink'));
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can create a weblink', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createCategory({ extension: 'com_weblinks' })
      .then((categoryId) => cy.api_post('/weblinks', {
        title: 'automated test weblink',
        alias: 'test-weblink',
        url: 'http://example.com',
        description: 'automated test weblink description',
        catid: categoryId,
        state: 1,
        language: '*',
      }))
      .then((response) => cy.wrap(response).its('body').its('data').its('attributes')
        .its('title')
        .should('include', 'automated test weblink'));
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can update a weblink', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink' })
      .then((weblink) => cy.api_patch(`/weblinks/${weblink.id}`, { title: 'updated automated test weblink' }))
      .then((response) => cy.wrap(response).its('body').its('data').its('attributes')
        .its('title')
        .should('include', 'updated automated test weblink'));
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can delete a weblink', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink', state: -2 })
      .then((weblink) => cy.api_delete(`/weblinks/${weblink.id}`))
      .then((response) => cy.wrap(response).its('status').should('eq', 204));
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });
});

describe('Test that weblinks API endpoint filters', () => {
  afterEach(() => {
    cy.task('queryDB', "DELETE FROM #__weblinks WHERE title LIKE '%automated test weblink%'");
    cy.task('queryDB', "DELETE FROM #__categories WHERE title LIKE '%automated test category%' AND extension = 'com_weblinks'");
  });

  it('can filter by category', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createCategory({ title: 'automated test category', extension: 'com_weblinks' })
      .then((categoryId) => {
        cy.db_createWeblink({ title: 'automated test weblink', catid: categoryId });
        cy.db_createWeblink({ title: 'automated test weblink 2' });

        cy.api_get(`/weblinks?filter[category]=${categoryId}`)
          .then((response) => {
            cy.wrap(response).its('body').its('data').should('have.length', 1);
            cy.wrap(response).its('body').its('data.0').its('attributes')
              .its('title')
              .should('include', 'automated test weblink');
          });
      });
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can filter by search term', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink' });
    cy.db_createWeblink({ title: 'another weblink' });

    cy.api_get('/weblinks?filter[search]=automated')
      .then((response) => {
        cy.wrap(response).its('body').its('data').should('have.length', 1);
        cy.wrap(response).its('body').its('data.0').its('attributes')
          .its('title')
          .should('include', 'automated test weblink');
      });
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can filter by state', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink', state: 1 });
    cy.db_createWeblink({ title: 'automated test weblink 2', state: 0 });

    cy.api_get('/weblinks?filter[state]=1')
      .then((response) => {
        cy.wrap(response).its('body').its('data').should('have.length', 1);
        cy.wrap(response).its('body').its('data.0').its('attributes')
          .its('title')
          .should('include', 'automated test weblink');
      });
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can sort the weblinks', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink a' });
    cy.db_createWeblink({ title: 'automated test weblink b' });

    cy.api_get('/weblinks?list[ordering]=title&list[direction]=DESC')
      .then((response) => {
        cy.wrap(response).its('body').its('data.0').its('attributes')
          .its('title')
          .should('include', 'automated test weblink b');
      });
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });

  it('can paginate the weblinks', () => {
    cy.db_enableExtension('1', 'plg_webservices_weblinks');
    cy.db_createWeblink({ title: 'automated test weblink 1' });
    cy.db_createWeblink({ title: 'automated test weblink 2' });

    cy.api_get('/weblinks?page[limit]=1&page[offset]=1')
      .then((response) => {
        cy.wrap(response).its('body').its('data').should('have.length', 1);
        cy.wrap(response).its('body').its('data.0').its('attributes')
          .its('title')
          .should('include', 'automated test weblink 2');
      });
    cy.db_enableExtension('0', 'plg_webservices_weblinks');
  });
});


describe('Test public Weblinks API reads', () => {
  const pluginName = 'plg_webservices_weblinks';

  let originalPublic;
  let originalMaxRequests;
  let originalEnabled;

  const anonymousGet = (path = '') => cy.visit('/')
    .then(() => cy.clearCookies())
    .then(() => cy.request({
      method: 'GET',
      url: `/api/index.php/v1/weblinks${path}`,
      failOnStatusCode: false,
    }));

  const cleanupFixtures = () => cy.task(
    'queryDB',
    "DELETE FROM #__weblinks WHERE title LIKE 'automated public API weblink%'",
  )
    .then(() => cy.db_deleteCategory({
      title: 'automated public API weblink public category',
    }))
    .then(() => cy.db_deleteCategory({
      title: 'automated public API weblink restricted category',
    }))
    .then(() => cy.db_deleteCategory({
      title: 'automated public API weblink unpublished category',
    }));

  before(() => cy.task(
    'queryDB',
    `SELECT params, enabled FROM #__extensions WHERE name = '${pluginName}'`,
  )
    .then((rows) => {
      expect(rows, 'Weblinks Web Services plugin').to.have.length(1);

      const params = JSON.parse(rows[0].params || '{}');

      originalPublic = params.public ?? false;
      originalMaxRequests = params.max_requests ?? 2;
      originalEnabled = rows[0].enabled;

      return cy.db_enableExtension('1', pluginName);
    })
    .then(() => cy.db_updateExtensionParameter('public', true, pluginName))
    .then(() => cy.db_updateExtensionParameter('max_requests', 100, pluginName)));

  after(() => cy.db_updateExtensionParameter('public', originalPublic, pluginName)
    .then(() => cy.db_updateExtensionParameter('max_requests', originalMaxRequests, pluginName))
    .then(() => cy.db_enableExtension(String(originalEnabled), pluginName)));

  beforeEach(cleanupFixtures);

  afterEach(cleanupFixtures);

  it('only returns published weblinks in published public categories', () => {
    let publicCategoryId;

    cy.db_createCategory({
      title: 'automated public API weblink public category',
      extension: 'com_weblinks',
      published: 1,
      access: 1,
    })
      .then((categoryId) => {
        publicCategoryId = categoryId;

        return cy.db_createWeblink({
          title: 'automated public API weblink public',
          state: 1,
          catid: publicCategoryId,
          access: 1,
        });
      })
      .then(() => cy.db_createWeblink({
        title: 'automated public API weblink unpublished',
        state: 0,
        catid: publicCategoryId,
        access: 1,
      }))
      .then(() => cy.db_createWeblink({
        title: 'automated public API weblink trashed',
        state: -2,
        catid: publicCategoryId,
        access: 1,
      }))
      .then(() => cy.db_createCategory({
        title: 'automated public API weblink restricted category',
        extension: 'com_weblinks',
        published: 1,
        access: 3,
      }))
      .then((categoryId) => cy.db_createWeblink({
        title: 'automated public API weblink in restricted category',
        catid: categoryId,
        state: 1,
        access: 1,
      }))
      .then(() => cy.db_createCategory({
        title: 'automated public API weblink unpublished category',
        extension: 'com_weblinks',
        published: 0,
        access: 1,
      }))
      .then((categoryId) => cy.db_createWeblink({
        title: 'automated public API weblink in unpublished category',
        catid: categoryId,
        state: 1,
        access: 1,
      }))
      .then(() => anonymousGet())
      .then((response) => {
        expect(response.status).to.equal(200);

        const titles = response.body.data.map((item) => item.attributes.title);

        expect(titles).to.include('automated public API weblink public');
        expect(titles).not.to.include('automated public API weblink unpublished');
        expect(titles).not.to.include('automated public API weblink trashed');
        expect(titles).not.to.include('automated public API weblink in restricted category');
        expect(titles).not.to.include('automated public API weblink in unpublished category');

        return anonymousGet('?filter[state]=-2');
      })
      .then((response) => {
        expect(response.status).to.equal(200);
        expect(response.body.data).to.have.length(0);
      });
  });

  it('does not return unpublished links by ID', () => {
    cy.db_createCategory({
      title: 'automated public API weblink public category',
      extension: 'com_weblinks',
      published: 1,
      access: 1,
    })
      .then((catid) => cy.db_createWeblink({
        title: 'automated public API weblink unpublished by id',
        state: 0,
        catid,
        access: 1,
      }))
      .then((weblink) => anonymousGet(`/${weblink.id}`))
      .then((response) => expect(response.status).to.equal(404));
  });

  it('does not return trashed links by ID', () => {
    cy.db_createCategory({
      title: 'automated public API weblink public category',
      extension: 'com_weblinks',
      published: 1,
      access: 1,
    })
      .then((catid) => cy.db_createWeblink({
        title: 'automated public API weblink trashed',
        state: -2,
        catid,
        access: 1,
      }))
      .then((weblink) => anonymousGet(`/${weblink.id}`))
      .then((response) => expect(response.status).to.equal(404));
  });

  it('does not return links outside their publication dates by ID', () => {
    cy.db_createCategory({
      title: 'automated public API weblink public category',
      extension: 'com_weblinks',
      published: 1,
      access: 1,
    })
      .then((catid) => cy.db_createWeblink({
        title: 'automated public API weblink scheduled',
        catid,
        access: 1,
        publish_up: '2999-01-01 00:00:00',
      }))
      .then((weblink) => anonymousGet(`/${weblink.id}`))
      .then((response) => expect(response.status).to.equal(404));
  });

  it('does not return links in unpublished categories by ID', () => {
    cy.db_createCategory({
      title: 'automated public API weblink unpublished category',
      extension: 'com_weblinks',
      published: 0,
      access: 1,
    })
      .then((catid) => cy.db_createWeblink({
        title: 'automated public API weblink in unpublished category',
        catid,
        state: 1,
        access: 1,
      }))
      .then((weblink) => anonymousGet(`/${weblink.id}`))
      .then((response) => expect(response.status).to.equal(404));
  });

  it('does not return links restricted from public view by ID', () => {
    cy.db_createCategory({
      title: 'automated public API weblink public category',
      extension: 'com_weblinks',
      published: 1,
      access: 1,
    })
      .then((catid) => cy.db_createWeblink({
        title: 'automated public API weblink restricted',
        catid,
        state: 1,
        access: 3,
      }))
      .then((weblink) => anonymousGet(`/${weblink.id}`))
      .then((response) => expect(response.status).to.equal(404));
  });
});
